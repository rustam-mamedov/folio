/**
 * @typedef {object} DocumentFormat How a file was stored, so it can be written back the same way.
 * @property {'utf-8' | 'utf-16le' | 'utf-16be'} encoding
 * @property {boolean} bom
 * @property {'\n' | '\r\n'} eol
 * @property {boolean} lossy True when some bytes could not be decoded.
 *
 * @typedef {object} FolioDocument One open tab.
 * @property {string} id
 * @property {string | null} filePath Null until the document is saved for the first time.
 * @property {string} fileName
 * @property {string} content What the user sees, including unsaved edits.
 * @property {string} savedContent What the file held when it was last read or written.
 * @property {string | null} revision Hash of that file; null when it is unknown and a save must ask first.
 * @property {DocumentFormat} [format]
 * @property {'reader' | 'editor'} mode
 * @property {boolean} isWelcome
 *
 * @typedef {object} FileOnDisk
 * @property {string} filePath
 * @property {string} name
 * @property {string} content
 * @property {string} revision
 * @property {DocumentFormat} format
 */

// Rendering takes time proportional to the text; past this size (in characters)
// the source editor, which only draws visible lines, is the better first view.
export const LARGE_DOCUMENT_LENGTH = 1_000_000

const createId = () => crypto.randomUUID()

/** @returns {FolioDocument} */
export function createWelcomeDocument(content) {
  return {
    id: 'welcome',
    filePath: null,
    fileName: 'Welcome to Folio.md',
    content,
    savedContent: content,
    revision: null,
    mode: 'reader',
    isWelcome: true,
  }
}

/**
 * @param {FileOnDisk} file
 * @param {Partial<FolioDocument>} [previous] The same tab in an earlier session.
 * @returns {FolioDocument}
 */
export function createFileDocument(file, previous = {}) {
  return {
    id: previous.id ?? createId(),
    filePath: file.filePath,
    fileName: file.name,
    content: file.content,
    savedContent: file.content,
    revision: file.revision,
    format: file.format,
    mode: previous.mode ?? (file.content.length > LARGE_DOCUMENT_LENGTH ? 'editor' : 'reader'),
    isWelcome: false,
  }
}

/** @returns {FolioDocument} */
export function createUntitledDocument(openDocuments) {
  const taken = new Set(openDocuments.map((document) => document.fileName))
  let fileName = 'Untitled.md'
  for (let number = 2; taken.has(fileName); number += 1) fileName = `Untitled ${number}.md`
  return {
    id: createId(),
    filePath: null,
    fileName,
    content: '',
    savedContent: '',
    revision: null,
    mode: 'editor',
    isWelcome: false,
  }
}

export const isDirty = (document) => document.content !== document.savedContent

export const displayName = (fileName) => fileName.replace(/\.[^.]+$/, '')
