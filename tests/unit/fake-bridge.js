const DEFAULT_FORMAT = { encoding: 'utf-8', bom: false, eol: '\n', lossy: false }

/** window.folio with an in-memory disk and scripted answers instead of dialogs. */
export function createFakeBridge({ files = {}, session = null } = {}) {
  const disk = new Map(Object.entries(files))
  const nameOf = (filePath) => filePath.split('/').at(-1)
  const write = (filePath, content) => {
    disk.set(filePath, content)
    return { filePath, name: nameOf(filePath), revision: `rev:${content}` }
  }

  const bridge = {
    disk,
    /** Answers for the next dialogs. */
    answers: { confirmClose: [], saveAs: [], overwrite: [] },
    asked: [],
    stored: session,
    setAside: null,
    formats: {},

    chooseFiles: async () => [],
    readFile: async (filePath) => {
      if (!disk.has(filePath)) throw new Error('The file no longer exists')
      const content = disk.get(filePath)
      const format = { ...DEFAULT_FORMAT, ...bridge.formats[filePath] }
      return { filePath, name: nameOf(filePath), content, revision: `rev:${content}`, format }
    },
    openLink: async (documentPath, href) =>
      href.endsWith('.md') ? bridge.readFile(documentPath.replace(/[^/]+$/, href)) : null,
    saveFile: async ({ filePath, content, revision }) => {
      const conflict = disk.has(filePath) && `rev:${disk.get(filePath)}` !== revision
      if (conflict) {
        bridge.asked.push(`overwrite ${nameOf(filePath)}`)
        if (!bridge.answers.overwrite.shift()) return null
      }
      return write(filePath, content)
    },
    saveFileAs: async ({ content, suggestedName, keepOriginal, filePath: original }) => {
      bridge.asked.push(`save as ${suggestedName}`)
      const filePath = bridge.answers.saveAs.shift()
      if (filePath && keepOriginal && filePath === original) throw new Error('Choose another name')
      return filePath ? write(filePath, content) : null
    },
    confirmClose: async (name) => {
      bridge.asked.push(`close ${name}`)
      return bridge.answers.confirmClose.shift()
    },
    loadSession: async () => bridge.stored,
    setSessionAside: async () => {
      bridge.setAside = bridge.stored
      bridge.stored = null
      return 'session.damaged-1.json'
    },
    saveSession: async (value) => {
      bridge.stored = structuredClone(value)
    },
    saveSessionNow: (value) => {
      bridge.stored = structuredClone(value)
      return true
    },
  }
  return bridge
}
