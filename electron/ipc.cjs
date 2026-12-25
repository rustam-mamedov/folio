// Every request the page can make. Each handler checks who is asking and which
// file is named before it touches the disk.
const path = require('node:path')
const { app, dialog, ipcMain, shell } = require('electron')
const {
  DOCUMENT_EXTENSIONS,
  DocumentConflictError,
  describeFileError,
  isSameFile,
  readDocument,
  writeDocument,
} = require('./documents.cjs')
const { resolveDocumentLink } = require('./links.cjs')
const { log } = require('./logger.cjs')
const { openExternal } = require('./web-security.cjs')

function registerIpc({ access, getWindow, onRendererReady, sessionStore }) {
  // Only the page in the main window may ask for anything.
  const isTrusted = (event) =>
    Boolean(event.senderFrame) && event.senderFrame === getWindow()?.webContents.mainFrame

  const handle = (channel, handler) => {
    ipcMain.handle(channel, async (event, ...args) => {
      if (!isTrusted(event)) throw new Error('Request from an unknown page')
      try {
        return await handler(...args)
      } catch (error) {
        log(`${channel} failed`, { message: error.message })
        throw new Error(describeFileError(error))
      }
    })
  }

  const open = async (filePath) => {
    log('open', { filePath })
    return readDocument(access.grant(filePath))
  }

  handle('file:open', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), {
      title: 'Open Markdown documents',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Markdown and text', extensions: DOCUMENT_EXTENSIONS },
        { name: 'All files', extensions: ['*'] },
      ],
    })
    return canceled ? [] : filePaths.map((filePath) => access.grant(filePath))
  })

  handle('file:read', (filePath) => readDocument(access.assert(filePath)))

  handle('file:open-link', async (documentPath, href) => {
    const target = resolveDocumentLink(access.assert(documentPath), href)
    return target ? open(target) : null
  })

  handle('file:save', async ({ filePath, content, format, revision }) => {
    access.assert(filePath)
    try {
      return await writeDocument(filePath, content, { format, expectedRevision: revision })
    } catch (error) {
      if (!(error instanceof DocumentConflictError)) throw error
    }
    const overwrite = await ask({
      message: `“${path.basename(filePath)}” was changed by another program`,
      detail: 'Saving now replaces those changes with the version you have in Folio.',
      buttons: ['Cancel', 'Overwrite'],
    })
    return overwrite === 1 ? writeDocument(filePath, content, { format }) : null
  })

  handle('file:save-as', async ({ filePath, content, format, suggestedName, keepOriginal }) => {
    const folder = filePath ? path.dirname(access.assert(filePath)) : ''
    const result = await dialog.showSaveDialog(getWindow(), {
      title: 'Save Markdown document',
      defaultPath: path.join(folder, path.basename(suggestedName)),
      filters: [
        { name: 'Markdown', extensions: ['md'] },
        { name: 'Text', extensions: ['txt'] },
      ],
    })
    if (result.canceled) return null
    if (keepOriginal && (await isSameFile(result.filePath, filePath))) {
      throw new Error('Choose another name, because the original holds text that Folio could not read')
    }
    // The dialog itself asks before replacing an existing file.
    return writeDocument(access.grant(result.filePath), content, { format })
  })

  handle('file:reveal', (filePath) => shell.showItemInFolder(access.assert(filePath)))

  handle('document:confirm-close', async (name) => {
    const answer = await ask({
      message: `Save changes to “${name}” before closing?`,
      detail: 'Your changes will be lost if you do not save them.',
      buttons: ['Save', 'Cancel', 'Don’t Save'],
    })
    return ['save', 'cancel', 'discard'][answer]
  })

  handle('session:load', () => {
    const session = sessionStore.load()
    log('session loaded', { documents: session?.documents?.length ?? 0 })
    access.grantSession(session)
    return session
  })

  handle('session:set-aside', () => sessionStore.setAside())

  handle('session:save', (session) => sessionStore.save(access.restrictSession(session)))

  // Synchronous on purpose: the page is about to go away and its answer decides
  // whether the window may close. Electron replies on the first assignment to
  // `returnValue`, so it is assigned exactly once.
  ipcMain.on('session:save-now', (event, session) => {
    event.returnValue = isTrusted(event) && storeBeforeClosing(session)
  })
  handle('window:set-title', (title) => getWindow()?.setTitle(String(title)))
  handle('window:ready', () => onRendererReady())
  handle('app:about', () => app.showAboutPanel())
  handle('shell:open-external', (url) => openExternal(url))

  function storeBeforeClosing(session) {
    try {
      sessionStore.saveSync(access.restrictSession(session))
      return true
    } catch (error) {
      log('session:save-now failed', { message: error.message })
      const answer = dialog.showMessageBoxSync(getWindow(), {
        type: 'warning',
        message: 'Folio could not store your open documents',
        detail: `${describeFileError(error)}. Unsaved changes will be lost if you close the window.`,
        buttons: ['Keep Open', 'Close Anyway'],
        cancelId: 0,
      })
      return answer === 1
    }
  }

  async function ask({ message, detail, buttons }) {
    const cancelId = buttons.indexOf('Cancel')
    const { response } = await dialog.showMessageBox(getWindow(), {
      type: 'warning',
      message,
      detail,
      buttons,
      defaultId: 0,
      cancelId,
    })
    return response
  }
}

module.exports = { registerIpc }
