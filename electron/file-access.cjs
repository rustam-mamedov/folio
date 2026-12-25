/**
 * The set of files the renderer may name in a request.
 *
 * The renderer displays untrusted Markdown, so it never gets to choose a path
 * by itself: a path is usable only after the main process has seen the user
 * pick it (a dialog, Finder, a link between documents) or has read it from the
 * session it saved earlier.
 */
function createFileAccess() {
  const granted = new Set()

  const has = (filePath) => typeof filePath === 'string' && granted.has(filePath)

  return {
    has,
    grant(filePath) {
      granted.add(filePath)
      return filePath
    },
    assert(filePath) {
      if (!has(filePath)) throw new Error('Folio has no access to this file')
      return filePath
    },
    /** Grants everything a stored session refers to. */
    grantSession(session) {
      for (const entry of sessionEntries(session)) {
        if (typeof entry?.filePath === 'string') granted.add(entry.filePath)
      }
    },
    /** Drops entries that name other files, so they cannot be granted on the next launch. */
    restrictSession(session) {
      const allowed = (entry) => entry && (entry.filePath == null || has(entry.filePath))
      return {
        ...session,
        documents: (session.documents ?? []).filter(allowed),
        recentFiles: (session.recentFiles ?? []).filter(allowed),
      }
    },
  }
}

const sessionEntries = (session) => [
  ...(Array.isArray(session?.documents) ? session.documents : []),
  ...(Array.isArray(session?.recentFiles) ? session.recentFiles : []),
]

module.exports = { createFileAccess }
