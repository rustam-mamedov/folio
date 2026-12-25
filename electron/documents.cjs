// Reading and writing Markdown files. The rest of the app works with plain
// strings and "\n" line endings; everything needed to put a file back the way
// it was found (encoding, byte order mark, line endings, metadata) stays here.
const { execFile } = require('node:child_process')
const { createHash, randomUUID } = require('node:crypto')
const fs = require('node:fs/promises')
const path = require('node:path')
const { promisify } = require('node:util')

const MARKDOWN_EXTENSIONS = ['md', 'markdown', 'mdown', 'mkd']
const DOCUMENT_EXTENSIONS = [...MARKDOWN_EXTENSIONS, 'txt']
const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024
/** @typedef {import('../src/workspace/documents.js').DocumentFormat} DocumentFormat */

/** @type {DocumentFormat} */
const DEFAULT_FORMAT = Object.freeze({ encoding: 'utf-8', bom: false, eol: '\n', lossy: false })

const BYTE_ORDER_MARKS = [
  { encoding: 'utf-8', bytes: Buffer.from([0xef, 0xbb, 0xbf]) },
  { encoding: 'utf-16le', bytes: Buffer.from([0xff, 0xfe]) },
  { encoding: 'utf-16be', bytes: Buffer.from([0xfe, 0xff]) },
]

/** The file on disk is no longer the one the user has been editing. */
class DocumentConflictError extends Error {
  constructor(filePath) {
    super(`${path.basename(filePath)} was changed by another program`)
    this.name = 'DocumentConflictError'
  }
}

function decodeDocument(bytes) {
  const mark = BYTE_ORDER_MARKS.find((candidate) =>
    bytes.subarray(0, candidate.bytes.length).equals(candidate.bytes),
  )
  const encoding = mark?.encoding ?? 'utf-8'
  const body = mark ? bytes.subarray(mark.bytes.length) : bytes
  if (!mark && body.includes(0)) throw new Error('This does not look like a text file')

  let text
  let lossy = false
  try {
    text = new TextDecoder(encoding, { fatal: true, ignoreBOM: true }).decode(body)
  } catch {
    // Still readable, but unknown bytes became U+FFFD. The caller must not write
    // this text back over the original.
    text = new TextDecoder(encoding, { ignoreBOM: true }).decode(body)
    lossy = true
  }

  return {
    content: text.replace(/\r\n?/g, '\n'),
    format: { encoding, bom: Boolean(mark), eol: detectLineEnding(text), lossy },
  }
}

function detectLineEnding(text) {
  const crlf = text.split('\r\n').length - 1
  const lf = text.split('\n').length - 1 - crlf
  return crlf > lf ? '\r\n' : '\n'
}

/** @param {string} content @param {DocumentFormat} [format] */
function encodeDocument(content, format = DEFAULT_FORMAT) {
  const text = format.eol === '\r\n' ? content.replace(/\n/g, '\r\n') : content
  const body = Buffer.from(text, format.encoding === 'utf-8' ? 'utf8' : 'utf16le')
  if (format.encoding === 'utf-16be') body.swap16()
  const mark = format.bom && BYTE_ORDER_MARKS.find((candidate) => candidate.encoding === format.encoding)
  return mark ? Buffer.concat([mark.bytes, body]) : body
}

const revisionOf = (bytes) => createHash('sha256').update(bytes).digest('hex')

async function readDocument(filePath) {
  const stats = await fs.stat(filePath)
  if (!stats.isFile()) throw new Error('This is not a file')
  if (stats.size > MAX_DOCUMENT_BYTES) {
    throw new Error(`The file is larger than ${MAX_DOCUMENT_BYTES / 1024 / 1024} MB`)
  }
  const bytes = await fs.readFile(filePath)
  return { filePath, name: path.basename(filePath), revision: revisionOf(bytes), ...decodeDocument(bytes) }
}

/**
 * Saves a document. With `expectedRevision` the save is refused when the file
 * no longer holds the version the edit started from, unless it already holds
 * exactly what is about to be written.
 *
 * @param {string} filePath
 * @param {string} content
 * @param {{ format?: DocumentFormat, expectedRevision?: string | null }} [options]
 */
async function writeDocument(filePath, content, { format = DEFAULT_FORMAT, expectedRevision } = {}) {
  const bytes = encodeDocument(content, format)
  const target = await resolveTarget(filePath)
  const revision = revisionOf(bytes)

  if (expectedRevision !== undefined) {
    const current = await readIfExists(target)
    if (current) {
      const currentRevision = revisionOf(current)
      if (currentRevision !== expectedRevision && currentRevision !== revision) {
        throw new DocumentConflictError(filePath)
      }
    }
  }

  await replaceFile(target, bytes)
  return { filePath, name: path.basename(filePath), revision }
}

// Renaming over a symlink would replace the link itself.
async function resolveTarget(filePath) {
  try {
    return await fs.realpath(filePath)
  } catch (error) {
    if (error.code === 'ENOENT') return filePath
    throw error
  }
}

async function readIfExists(filePath) {
  try {
    return await fs.readFile(filePath)
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

/** True when both paths lead to one file, also through a link or another spelling of the name. */
async function isSameFile(first, second) {
  const [a, b] = await Promise.all([first, second].map((name) => fs.stat(name).catch(() => null)))
  return Boolean(a && b) && a.dev === b.dev && a.ino === b.ino
}

/**
 * Writes through a temporary sibling and a rename, so a crash or a full disk
 * leaves either the old file or the new one, never half of it. At worst a hidden
 * `.folio-*.tmp` stays behind. The sibling starts as a copy of the original,
 * which carries over permissions, Finder tags and other extended attributes.
 */
async function replaceFile(target, bytes) {
  const isNew = !(await exists(target))
  // Asked first, because a rename would replace even a read-only file, and a copy
  // of a file locked in Finder is locked too and could not be removed again.
  if (!isNew) await fs.access(target, fs.constants.W_OK)

  const temporary = path.join(path.dirname(target), `.folio-${randomUUID()}.tmp`)
  try {
    await fs.writeFile(temporary, '', { flag: 'wx' })
    if (!isNew) await copyWithMetadata(target, temporary)
    const handle = await fs.open(temporary, 'r+')
    try {
      await handle.truncate()
      await handle.writeFile(bytes)
      await handle.sync()
    } finally {
      await handle.close()
    }
    await fs.rename(temporary, target)
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => {})
    // A writable file can live in a folder that does not allow new files.
    if (error.code !== 'EACCES' && error.code !== 'EPERM') throw error
    await fs.writeFile(target, bytes)
  }
}

const exists = (filePath) =>
  fs.access(filePath).then(
    () => true,
    () => false,
  )

// On macOS fs.copyFile drops extended attributes, and with them Finder tags.
const copyWithMetadata = (source, destination) =>
  process.platform === 'darwin'
    ? promisify(execFile)('/bin/cp', ['-p', source, destination])
    : fs.copyFile(source, destination)

const FILE_ERRORS = {
  ENOENT: 'The file no longer exists',
  EACCES: 'You do not have permission to use this file',
  EPERM: 'The file is locked or you do not have permission to use it',
  EROFS: 'The disk is read-only',
  ENOSPC: 'The disk is full',
}

const describeFileError = (error) => FILE_ERRORS[error.code] ?? error.message

module.exports = {
  DEFAULT_FORMAT,
  DOCUMENT_EXTENSIONS,
  DocumentConflictError,
  MARKDOWN_EXTENSIONS,
  MAX_DOCUMENT_BYTES,
  decodeDocument,
  describeFileError,
  encodeDocument,
  isSameFile,
  readDocument,
  writeDocument,
}
