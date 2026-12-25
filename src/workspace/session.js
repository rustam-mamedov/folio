import { createFileDocument, isDirty } from './documents.js'

export const RECENT_LIMIT = 14

/**
 * What is stored between launches. A saved document is only a reference to its
 * file; the text is kept for drafts, because nothing else holds a copy of it.
 */
export function toSession({ documents, activeId, recentFiles, libraryOpen, outlineOpen }) {
  return {
    documents: documents
      .filter((document) => !document.isWelcome)
      .map(({ id, filePath, fileName, mode, content, savedContent, format }) =>
        filePath && content === savedContent
          ? { id, filePath, fileName, mode }
          : { id, filePath, fileName, mode, content, savedContent, format },
      ),
    activeId,
    recentFiles,
    libraryOpen,
    outlineOpen,
  }
}

/**
 * Rebuilds the open documents from a stored session, reading saved files again.
 * One damaged entry must not cost the others: it is left out and reported.
 *
 * @param {any} session As stored, possibly by an older version.
 * @param {(filePath: string) => Promise<import('./documents.js').FileOnDisk>} readFile
 */
export async function fromSession(session, readFile) {
  const entries = asArray(session.documents)
  const stored = entries.filter(isDocumentEntry).map(withUnixLineEndings)
  const missing = []
  const documents = await Promise.all(
    stored.map(async (entry) => {
      const file = entry.filePath ? await readFile(entry.filePath).catch(() => null) : null
      if (typeof entry.content === 'string' && isDirty(entry)) return restoreDraft(entry, file)
      if (file) return createFileDocument(file, entry)
      if (entry.filePath) missing.push(entry.fileName)
      return entry.filePath ? null : restoreDraft(entry, null)
    }),
  )

  return {
    isDamaged: !Array.isArray(session.documents) || stored.length < entries.length,
    missing,
    documents: documents.filter((document) => document !== null),
    activeId: session.activeId,
    recentFiles: asArray(session.recentFiles)
      .filter((entry) => typeof entry?.filePath === 'string' && typeof entry.name === 'string')
      .slice(0, RECENT_LIMIT),
    libraryOpen: session.libraryOpen ?? true,
    outlineOpen: session.outlineOpen ?? true,
  }
}

/**
 * A draft keeps its text whatever happened to the file. If the file is no longer
 * the one the draft was based on, `revision` stays null and saving asks first.
 *
 * @returns {import('./documents.js').FolioDocument}
 */
function restoreDraft(entry, file) {
  const { content = '', savedContent = '' } = entry
  const isBase = file && (file.content === savedContent || file.content === content)
  return {
    id: entry.id,
    filePath: entry.filePath ?? null,
    fileName: String(entry.fileName ?? 'Untitled.md'),
    content,
    savedContent: file?.content ?? savedContent,
    revision: isBase ? file.revision : null,
    format: file?.format ?? entry.format,
    mode: entry.mode === 'editor' ? 'editor' : 'reader',
    isWelcome: false,
  }
}

const isTextOrMissing = (value) => value == null || typeof value === 'string'

const isDocumentEntry = (entry) =>
  typeof entry?.id === 'string' && [entry.filePath, entry.content, entry.savedContent].every(isTextOrMissing)

const asArray = (value) => (Array.isArray(value) ? value : [])

// Folio 0.5 and older stored the text with the line endings of the file.
const withUnixLineEndings = (entry) => ({
  ...entry,
  content: entry.content?.replace(/\r\n?/g, '\n'),
  savedContent: entry.savedContent?.replace(/\r\n?/g, '\n'),
})
