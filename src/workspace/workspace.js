import {
  LARGE_DOCUMENT_LENGTH,
  createFileDocument,
  createUntitledDocument,
  createWelcomeDocument,
  displayName,
  isDirty,
} from './documents.js'
import { RECENT_LIMIT, fromSession, toSession } from './session.js'

const STORE_DELAY = 800
const STORED_KEYS = ['documents', 'activeId', 'recentFiles', 'libraryOpen', 'outlineOpen']

/**
 * Everything that is open and everything that can happen to it.
 *
 * This is a plain store without React or Electron: components read it through
 * `useWorkspace`, and `bridge` (window.folio in the app) is the only way out.
 * That keeps the rules about tabs, drafts and saving in one testable place.
 *
 * @param {{ bridge: import('../bridge.d.ts').Bridge, welcomeText: string }} options
 */
export function createWorkspace({ bridge, welcomeText }) {
  const welcome = createWelcomeDocument(welcomeText)
  let state = {
    /** @type {import('./documents.js').FolioDocument[]} */
    documents: [welcome],
    activeId: welcome.id,
    recentFiles: [],
    libraryOpen: true,
    outlineOpen: true,
    ready: false,
    toast: null,
  }

  const listeners = new Set()
  const openQueue = createQueue()
  // Saves and reloads run one at a time. Each of them compares the file with the
  // last known revision, which is only meaningful after the previous one is done.
  const fileQueue = createQueue()

  function update(patch) {
    state = { ...state, ...patch }
    if (STORED_KEYS.some((key) => key in patch)) scheduleStore()
    for (const listener of listeners) listener()
  }

  const find = (id) => state.documents.find((document) => document.id === id)
  const findByPath = (filePath) => state.documents.find((document) => document.filePath === filePath)

  function patchDocument(id, patch) {
    update({
      documents: state.documents.map((document) =>
        document.id === id ? { ...document, ...patch } : document,
      ),
    })
  }

  function notify(message, { kind = 'success', action = null } = {}) {
    update({ toast: { id: crypto.randomUUID(), message, kind, action } })
  }

  const notifyError = (message) => notify(message, { kind: 'error' })

  // --- Session -------------------------------------------------------------

  let storeTimer = null
  let storeFailed = false

  // Runs at a steady pace while the user types instead of waiting for a pause,
  // so a crash costs less than a second of work.
  function scheduleStore() {
    if (!state.ready || storeTimer) return
    storeTimer = setTimeout(async () => {
      storeTimer = null
      try {
        await bridge.saveSession(toSession(state))
        storeFailed = false
      } catch (error) {
        if (!storeFailed) notifyError(`Drafts are not being stored: ${error.message}`)
        storeFailed = true
      }
    }, STORE_DELAY)
  }

  /** Stores the session before the window goes away. False means: stay open. */
  function storeNow() {
    // Closing during start-up must not replace the stored session with an empty one.
    if (!state.ready) return true
    clearTimeout(storeTimer)
    storeTimer = null
    return bridge.saveSessionNow(toSession(state))
  }

  async function restore() {
    let hasDamage = false
    try {
      const session = await bridge.loadSession()
      if (session) {
        const { isDamaged, missing, documents, activeId, ...rest } = await fromSession(
          session,
          bridge.readFile,
        )
        const restored = documents.length ? documents : state.documents
        const active = restored.find((document) => document.id === activeId) ?? restored[0]
        update({ ...rest, documents: restored, activeId: active.id })
        if (missing.length) notifyError(`Could not reopen ${missing.join(', ')}: the file cannot be read`)
        hasDamage = isDamaged
      }
    } catch {
      hasDamage = true
    }
    // Before `ready`, because from then on every change overwrites the file.
    if (hasDamage) await setSessionAside()
    update({ ready: true })
    if (hasDamage) scheduleStore()
  }

  async function setSessionAside() {
    try {
      const name = await bridge.setSessionAside()
      notifyError(`Some documents of the last session could not be restored. It is kept as ${name}`)
    } catch (error) {
      notifyError(`The last session could not be restored: ${error.message}`)
    }
  }

  // --- Opening -------------------------------------------------------------

  /** Opens files one after another, so tabs keep the order in which they were asked for. */
  function openPaths(filePaths) {
    return openQueue.run(async () => {
      let opened = 0
      for (const filePath of filePaths) {
        const existing = findByPath(filePath)
        if (existing) {
          activate(existing.id)
          continue
        }
        try {
          addFile(await bridge.readFile(filePath))
          opened += 1
        } catch (error) {
          update({ recentFiles: state.recentFiles.filter((entry) => entry.filePath !== filePath) })
          notifyError(`Could not open ${filePath.split('/').at(-1)}: ${error.message}`)
        }
      }
      if (opened > 1) notify(`Opened ${opened} files`)
    })
  }

  function addFile(file) {
    // The same file may have been opened while this one was being read.
    const existing = findByPath(file.filePath)
    const document = existing ?? createFileDocument(file)
    if (!existing) update({ documents: [...withoutWelcome(), document] })
    select(document)

    if (document.format?.lossy) {
      notifyError(`${file.name} is not valid UTF-8 text. Saving will create a new file.`)
    } else if (document.content.length > LARGE_DOCUMENT_LENGTH) {
      notify(`${file.name} is large, so it opened in the source editor`)
    } else {
      notify(`Opened ${file.name}`)
    }
  }

  async function chooseFiles() {
    try {
      await openPaths(await bridge.chooseFiles())
    } catch (error) {
      notifyError(`Could not open the file: ${error.message}`)
    }
  }

  async function openLink(documentId, href) {
    const { filePath } = find(documentId) ?? {}
    if (!filePath) {
      notifyError('Save this document first: the link is relative to its folder')
      return
    }
    try {
      const file = await bridge.openLink(filePath, href)
      if (file) addFile(file)
      else notifyError('Only links to Markdown and text files open in Folio')
    } catch (error) {
      notifyError(`Could not open the link: ${error.message}`)
    }
  }

  function createDocument() {
    const document = createUntitledDocument(state.documents)
    update({ documents: [...withoutWelcome(), document], activeId: document.id })
  }

  const withoutWelcome = () => state.documents.filter((document) => !document.isWelcome)

  // --- Recent files --------------------------------------------------------

  function touchRecent({ filePath, fileName }) {
    if (!filePath) return
    const entry = { filePath, name: fileName, lastOpened: new Date().toISOString() }
    const others = state.recentFiles.filter((item) => item.filePath !== filePath)
    update({ recentFiles: [entry, ...others].slice(0, RECENT_LIMIT) })
  }

  function reopenRecent() {
    const recent = state.recentFiles.find((entry) => !findByPath(entry.filePath)) ?? state.recentFiles[0]
    if (recent) openPaths([recent.filePath])
    else notifyError('There are no recent files yet')
  }

  /** Removes an entry from the list only: the file and its tab stay. */
  function forgetRecent(filePath) {
    const index = state.recentFiles.findIndex((entry) => entry.filePath === filePath)
    if (index === -1) return
    const entry = state.recentFiles[index]
    update({ recentFiles: state.recentFiles.toSpliced(index, 1) })
    const undo = () => {
      if (state.recentFiles.some((item) => item.filePath === filePath)) return
      update({ recentFiles: state.recentFiles.toSpliced(index, 0, entry) })
    }
    notify(`Removed ${entry.name} from recent files`, { action: { label: 'Undo', run: undo } })
  }

  // --- Tabs ----------------------------------------------------------------

  function select(document) {
    update({ activeId: document.id })
    touchRecent(document)
  }

  function activate(id) {
    const document = find(id)
    if (!document) return
    select(document)
    refresh(id)
  }

  function cycle(direction) {
    const count = state.documents.length
    const index = state.documents.findIndex((document) => document.id === state.activeId)
    if (count > 1) activate(state.documents[(index + direction + count) % count].id)
  }

  function move(id, targetId) {
    const from = state.documents.findIndex((document) => document.id === id)
    const to = state.documents.findIndex((document) => document.id === targetId)
    if (from === -1 || to === -1 || from === to) return
    update({ documents: state.documents.toSpliced(from, 1).toSpliced(to, 0, state.documents[from]) })
  }

  function setMode(mode, id = state.activeId) {
    patchDocument(id, { mode })
  }

  /** For a document that the reader cannot draw. */
  function fallBackToSource(id) {
    setMode('editor', id)
    notifyError(`${find(id).fileName} cannot be shown as a page, so it opened in the source editor`)
  }

  function edit(id, content) {
    const document = find(id)
    if (!document || document.content === content) return
    // Once somebody writes in the sample document it is theirs, and it has to be
    // stored and guarded like any other draft.
    patchDocument(id, { content, isWelcome: false })
  }

  const closing = new Set()

  async function close(id = state.activeId) {
    const document = find(id)
    if (!document || closing.has(id)) return
    if (isDirty(document)) {
      closing.add(id)
      try {
        const answer = await bridge.confirmClose(document.fileName)
        if (answer === 'cancel' || (answer === 'save' && !(await save(id)))) return
        // Somebody kept typing while the file was being written.
        if (answer === 'save' && isDirty(find(id))) return
      } finally {
        closing.delete(id)
      }
    }
    const index = state.documents.findIndex((item) => item.id === id)
    if (index === -1) return
    const remaining = state.documents.toSpliced(index, 1)
    const documents = remaining.length ? remaining : [welcome]
    const neighbour = documents[Math.min(index, documents.length - 1)]
    update({ documents, activeId: state.activeId === id ? neighbour.id : state.activeId })
  }

  // --- Saving --------------------------------------------------------------

  /** @returns {Promise<boolean>} False when the user cancelled or the save failed. */
  function save(id = state.activeId, { as = false } = {}) {
    return fileQueue.run(async () => {
      const document = find(id)
      if (!document) return false
      const { content, filePath, fileName, revision } = document
      const isLossy = Boolean(document.format?.lossy)
      const format = isLossy ? undefined : document.format
      const suggestedName = isLossy ? fileName.replace(/(\.[^.]+)?$/, ' (UTF-8)$1') : fileName
      try {
        const saved =
          as || !filePath || isLossy
            ? await bridge.saveFileAs({ filePath, content, format, suggestedName, keepOriginal: isLossy })
            : await bridge.saveFile({ filePath, content, format, revision })
        if (!saved) return false
        markSaved(id, saved, { content, format })
        notify('Saved')
        return true
      } catch (error) {
        notifyError(`Could not save ${displayName(fileName)}: ${error.message}`)
        return false
      }
    })
  }

  // `content` is what was written. The user may have kept typing meanwhile, and
  // that text must stay marked as unsaved.
  function markSaved(id, { filePath, name, revision }, { content, format }) {
    update({
      documents: state.documents.flatMap((document) => {
        if (document.id === id) {
          return {
            ...document,
            filePath,
            fileName: name,
            revision,
            format,
            savedContent: content,
            isWelcome: false,
          }
        }
        if (document.filePath !== filePath) return document
        // "Save As" replaced a file that is open in another tab. That tab is out
        // of date, unless it holds edits: then it lives on as an unsaved draft.
        return isDirty(document) ? { ...document, filePath: null, revision: null } : []
      }),
    })
    const document = find(id)
    if (document) touchRecent(document)
  }

  async function saveAll() {
    const dirty = state.documents.filter(isDirty)
    for (const document of dirty) {
      // The dialog for an untitled document should appear over that document.
      if (!document.filePath) activate(document.id)
      if (!(await save(document.id))) return
    }
    if (dirty.length > 1) notify(`Saved ${dirty.length} documents`)
  }

  /** Picks up changes another program made to the file behind a tab. */
  function refresh(id = state.activeId) {
    return fileQueue.run(async () => {
      const { filePath } = find(id) ?? {}
      // A file that cannot be read now is left as it is on screen.
      const file = filePath && (await bridge.readFile(filePath).catch(() => null))
      const document = find(id)
      if (!file || document?.filePath !== filePath || document.revision === file.revision) return
      // With unsaved edits both versions matter: keep ours, and let the save ask.
      if (isDirty(document) && document.content !== file.content) return
      const { content, revision, format } = file
      const changed = document.content !== content
      patchDocument(id, { content, savedContent: content, revision, format })
      if (changed) notify(`${file.name} changed on disk and was reloaded`)
    })
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    activate,
    chooseFiles,
    close,
    createDocument,
    cycle,
    dismissToast: () => update({ toast: null }),
    edit,
    fallBackToSource,
    forgetRecent,
    move,
    openLink,
    openPaths,
    refresh,
    reopenRecent,
    restore,
    save,
    saveAll,
    setMode,
    storeNow,
    toggleLibrary: () => update({ libraryOpen: !state.libraryOpen }),
    toggleOutline: () => update({ outlineOpen: !state.outlineOpen }),
  }
}

function createQueue() {
  /** @type {Promise<unknown>} */
  let last = Promise.resolve()
  return {
    /**
     * @template T
     * @param {() => Promise<T>} task
     * @returns {Promise<T>}
     */
    run(task) {
      const result = last.then(task)
      last = result.catch(() => {})
      return result
    },
  }
}
