import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import documents from '../../electron/documents.cjs'

const {
  DocumentConflictError,
  MAX_DOCUMENT_BYTES,
  decodeDocument,
  encodeDocument,
  isSameFile,
  readDocument,
  writeDocument,
} = documents

// Permissions do not stop root, which is the usual user in containers.
const isRoot = process.getuid?.() === 0

let folder
before(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'folio-documents-'))
})
after(() => fs.rm(folder, { recursive: true }))

async function createFile(name, bytes) {
  const filePath = path.join(folder, name)
  await fs.writeFile(filePath, bytes)
  return filePath
}

const roundTrips = {
  'UTF-8': Buffer.from('# Caf\u00e9 \u2615\n\ntext\n'),
  'UTF-8 with a byte order mark': Buffer.from('\ufeff# Title\n'),
  'Windows line endings': Buffer.from('# Title\r\n\r\ntext\r\n'),
  'UTF-16 LE': Buffer.from('\ufeff# Title\r\ntext', 'utf16le'),
  'UTF-16 BE': Buffer.from('\ufeff# Title\ntext', 'utf16le').swap16(),
  'an empty file': Buffer.alloc(0),
}

for (const [name, bytes] of Object.entries(roundTrips)) {
  test(`${name}: opening and saving changes no byte`, () => {
    const { content, format } = decodeDocument(bytes)
    assert.ok(!content.includes('\r'))
    assert.ok(!content.startsWith('\ufeff'))
    assert.deepEqual(encodeDocument(content, format), bytes)
  })
}

test('an edit keeps the line endings of the file', async () => {
  const filePath = await createFile('crlf.md', 'one\r\ntwo\r\n')
  const { content, format, revision } = await readDocument(filePath)
  await writeDocument(filePath, `${content}three\n`, { format, expectedRevision: revision })
  assert.equal(await fs.readFile(filePath, 'utf8'), 'one\r\ntwo\r\nthree\r\n')
})

test('text in a legacy encoding is readable but marked as lossy', () => {
  const { content, format } = decodeDocument(Buffer.from([0x63, 0x61, 0x66, 0xe9])) // "café" in Latin-1
  assert.equal(content, 'caf\ufffd')
  assert.equal(format.lossy, true)
})

test('binary files, folders and huge files are refused', async () => {
  const binary = await createFile('picture.md', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]))
  await assert.rejects(readDocument(binary), /does not look like a text file/)
  await assert.rejects(readDocument(folder), /not a file/)

  const huge = await createFile('huge.md', '')
  await fs.truncate(huge, MAX_DOCUMENT_BYTES + 1)
  await assert.rejects(readDocument(huge), /larger than 20 MB/)
})

test('a save is refused when another program changed the file', async () => {
  const filePath = await createFile('shared.md', 'original')
  const { revision } = await readDocument(filePath)
  await fs.writeFile(filePath, 'changed elsewhere')

  await assert.rejects(
    writeDocument(filePath, 'mine', { expectedRevision: revision }),
    (error) => error instanceof DocumentConflictError,
  )
  assert.equal(await fs.readFile(filePath, 'utf8'), 'changed elsewhere')

  await writeDocument(filePath, 'mine')
  assert.equal(await fs.readFile(filePath, 'utf8'), 'mine')
})

test('a save without a known revision is refused while the file exists', async () => {
  const filePath = await createFile('unknown.md', 'somebody else wrote this')
  await assert.rejects(writeDocument(filePath, 'mine', { expectedRevision: null }), DocumentConflictError)
})

test('a deleted file is created again', async () => {
  const filePath = await createFile('deleted.md', 'original')
  const { revision } = await readDocument(filePath)
  await fs.rm(filePath)
  await writeDocument(filePath, 'draft', { expectedRevision: revision })
  assert.equal(await fs.readFile(filePath, 'utf8'), 'draft')
})

test('the revision returned by a save matches the next read', async () => {
  const filePath = await createFile('revision.md', 'one')
  const saved = await writeDocument(filePath, 'two')
  assert.equal(saved.revision, (await readDocument(filePath)).revision)
})

test('saving through a symbolic link changes its target and keeps the link', async () => {
  const target = await createFile('target.md', 'old')
  const link = path.join(folder, 'link.md')
  await fs.symlink(target, link)
  await writeDocument(link, 'new')
  assert.equal(await fs.readFile(target, 'utf8'), 'new')
  assert.ok((await fs.lstat(link)).isSymbolicLink())
})

test('saving keeps permissions and leaves no temporary files', async () => {
  const filePath = await createFile('private.md', 'old')
  await fs.chmod(filePath, 0o600)
  await writeDocument(filePath, 'new')
  assert.equal((await fs.stat(filePath)).mode & 0o777, 0o600)
  assert.deepEqual(
    (await fs.readdir(folder)).filter((name) => name.endsWith('.tmp')),
    [],
  )
})

test('saving keeps Finder tags', { skip: process.platform !== 'darwin' }, async () => {
  const filePath = await createFile('tagged.md', 'old')
  const attribute = 'com.apple.metadata:_kMDItemUserTags'
  execFileSync('xattr', ['-w', attribute, 'Red', filePath])
  await writeDocument(filePath, 'new')
  assert.equal(execFileSync('xattr', ['-p', attribute, filePath], { encoding: 'utf8' }).trim(), 'Red')
})

test('a writable file in a read-only folder can still be saved', { skip: isRoot }, async () => {
  const locked = path.join(folder, 'locked')
  await fs.mkdir(locked)
  const filePath = path.join(locked, 'note.md')
  await fs.writeFile(filePath, 'old')
  await fs.chmod(locked, 0o500)
  try {
    await writeDocument(filePath, 'new')
    assert.equal(await fs.readFile(filePath, 'utf8'), 'new')
  } finally {
    await fs.chmod(locked, 0o700)
  }
})

test('a program that is reading the file never sees half of the new text', async () => {
  const filePath = await createFile('shared.md', 'old text')
  const reader = await fs.open(filePath)
  try {
    await writeDocument(filePath, 'new')
    assert.equal(await reader.readFile('utf8'), 'old text')
  } finally {
    await reader.close()
  }
})

test('a file locked in Finder stays as it is', { skip: process.platform !== 'darwin' }, async () => {
  const filePath = await createFile('locked.md', 'original')
  execFileSync('chflags', ['uchg', filePath])
  try {
    await assert.rejects(writeDocument(filePath, 'new'), { code: 'EPERM' })
    assert.equal(await fs.readFile(filePath, 'utf8'), 'original')
    assert.deepEqual(
      (await fs.readdir(folder)).filter((name) => name.endsWith('.tmp')),
      [],
    )
  } finally {
    execFileSync('chflags', ['nouchg', filePath])
  }
})

test('one file is recognised under several names', async () => {
  const filePath = await createFile('one.md', '')
  await fs.symlink(filePath, path.join(folder, 'alias.md'))
  assert.equal(await isSameFile(filePath, path.join(folder, 'alias.md')), true)
  assert.equal(await isSameFile(filePath, await createFile('two.md', '')), false)
  assert.equal(await isSameFile(filePath, path.join(folder, 'missing.md')), false)
})

test('a failed save leaves the original and no temporary file', { skip: isRoot }, async () => {
  const filePath = await createFile('read-only.md', 'original')
  await fs.chmod(filePath, 0o400)
  await assert.rejects(writeDocument(filePath, 'new'))
  assert.equal(await fs.readFile(filePath, 'utf8'), 'original')
  assert.deepEqual(
    (await fs.readdir(folder)).filter((name) => name.endsWith('.tmp')),
    [],
  )
})
