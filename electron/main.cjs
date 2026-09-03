const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { log, logFilePath } = require('./logger.cjs')

let mainWindow = null
let rendererReady = false
const queuedPaths = []

// Mirrors --rail-width / --toolbar-height in src/styles.css. The traffic lights
// sit in the dark rail's top band, centred against the rail rather than inset
// from the window edge, and vertically centred on the same 52pt toolbar row the
// sidebar header and the document toolbar share. Electron positions the cluster
// by the bounding box of the three buttons, so centring needs that box's real
// size — and macOS 26 (Darwin 25) grew the buttons from 12pt on a 20pt pitch
// (12 + 20 + 20 = 52pt wide) to 14pt on a 23pt pitch (14 + 23 + 23 = 60pt).
const RAIL_WIDTH = 76
const TOOLBAR_HEIGHT = 52
const isTahoeOrLater = Number.parseInt(require('node:os').release(), 10) >= 25
const TRAFFIC_LIGHTS = isTahoeOrLater ? { width: 60, height: 14 } : { width: 52, height: 12 }
const trafficLightPosition = {
  x: Math.round((RAIL_WIDTH - TRAFFIC_LIGHTS.width) / 2),
  y: Math.round((TOOLBAR_HEIGHT - TRAFFIC_LIGHTS.height) / 2),
}

if (process.platform === 'darwin') {
  app.on('open-file', (event, filePath) => {
    event.preventDefault()
    const canSend = hasReadyRenderer()
    log('main', 'open-file', { filePath, delivery: canSend ? 'send' : 'queue', appReady: app.isReady() })

    if (canSend) {
      mainWindow.webContents.send('file:open-path', filePath)
      bringMainWindowForward()
      return
    }

    if (!queuedPaths.includes(filePath)) queuedPaths.push(filePath)

    // On macOS, opening a document does not reliably emit `activate` when the
    // app is still running without windows. Recreate the window here so the
    // queued path is delivered as soon as its renderer is ready.
    if (app.isReady() && (!mainWindow || mainWindow.isDestroyed())) createWindow()
  })
}

function hasReadyRenderer() {
  return Boolean(
    mainWindow
    && !mainWindow.isDestroyed()
    && !mainWindow.webContents.isDestroyed()
    && rendererReady,
  )
}

function bringMainWindowForward() {
  if (!mainWindow || mainWindow.isDestroyed()) return
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function sendCommand(command) {
  mainWindow?.webContents.send('menu:command', command)
}

function createMenu() {
  const template = [
    {
      label: 'Folio',
      submenu: [
        { role: 'about', label: 'About Folio' },
        { type: 'separator' },
        { role: 'hide', label: 'Hide Folio' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit', label: 'Quit Folio' },
      ],
    },
    {
      label: 'File',
      submenu: [
        { label: 'New Document', accelerator: 'CmdOrCtrl+N', click: () => sendCommand('new') },
        { label: 'Open…', accelerator: 'CmdOrCtrl+O', click: () => sendCommand('open') },
        { label: 'Reopen Last Closed', accelerator: 'CmdOrCtrl+Shift+T', click: () => sendCommand('reopen-recent') },
        { label: 'Close Document', accelerator: 'CmdOrCtrl+W', click: () => sendCommand('close') },
        { type: 'separator' },
        { label: 'Save', accelerator: 'CmdOrCtrl+S', click: () => sendCommand('save') },
        { label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: () => sendCommand('save-as') },
        { label: 'Save All', accelerator: 'CmdOrCtrl+Alt+S', click: () => sendCommand('save-all') },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' }, { role: 'redo' }, { type: 'separator' },
        { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' },
        { type: 'separator' },
        { label: 'Find…', accelerator: 'CmdOrCtrl+F', click: () => sendCommand('find') },
        { label: 'Find Next', accelerator: 'CmdOrCtrl+G', click: () => sendCommand('find-next') },
        { label: 'Find Previous', accelerator: 'CmdOrCtrl+Shift+G', click: () => sendCommand('find-previous') },
      ],
    },
    {
      label: 'View',
      submenu: [
        { label: 'Reader', accelerator: 'CmdOrCtrl+1', click: () => sendCommand('reader') },
        { label: 'Source Editor', accelerator: 'CmdOrCtrl+2', click: () => sendCommand('editor') },
        { label: 'Toggle Library', accelerator: 'CmdOrCtrl+Shift+L', click: () => sendCommand('library') },
        { label: 'Toggle Outline', accelerator: 'CmdOrCtrl+Shift+O', click: () => sendCommand('outline') },
        { type: 'separator' },
        { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' },
        { type: 'separator' }, { role: 'togglefullscreen' },
      ],
    },
    {
      role: 'windowMenu',
      submenu: [
        { label: 'Next Document', accelerator: 'Ctrl+Tab', click: () => sendCommand('next-tab') },
        { label: 'Previous Document', accelerator: 'Ctrl+Shift+Tab', click: () => sendCommand('previous-tab') },
        { type: 'separator' },
        { role: 'minimize' }, { role: 'zoom' }, { type: 'separator' }, { role: 'front' },
      ],
    },
    {
      role: 'help',
      submenu: [
        { label: 'Markdown Guide', click: () => shell.openExternal('https://www.markdownguide.org/basic-syntax/') },
      ],
    },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function createWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    bringMainWindowForward()
    return mainWindow
  }

  rendererReady = false
  const window = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 860,
    minHeight: 620,
    title: 'Folio',
    titleBarStyle: 'hidden',
    trafficLightPosition,
    backgroundColor: '#f4f1e9',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  mainWindow = window

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) shell.openExternal(url)
    return { action: 'deny' }
  })

  window.once('ready-to-show', () => {
    if (mainWindow === window) bringMainWindowForward()
  })
  window.on('closed', () => {
    if (mainWindow !== window) return
    mainWindow = null
    rendererReady = false
  })

  window.webContents.on('did-start-loading', () => {
    if (mainWindow === window) rendererReady = false
  })

  window.webContents.on('did-finish-load', () => {
    if (mainWindow !== window || window.isDestroyed()) return
    rendererReady = true
    const pending = queuedPaths.splice(0)
    log('main', 'did-finish-load', { queued: pending.length })
    pending.forEach((filePath) => window.webContents.send('file:open-path', filePath))
    if (pending.length) bringMainWindowForward()
  })

  if (process.env.VITE_DEV_SERVER_URL) window.loadURL(process.env.VITE_DEV_SERVER_URL)
  else window.loadURL(pathToFileURL(path.join(__dirname, '..', 'dist', 'index.html')).toString())

  return window
}

ipcMain.handle('file:open', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open a Markdown document',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Markdown', extensions: ['md', 'markdown', 'mdown', 'mkd', 'txt'] },
      { name: 'All files', extensions: ['*'] },
    ],
  })
  if (result.canceled || !result.filePaths.length) return []
  return Promise.all(result.filePaths.map(readDocument))
})

async function readDocument(filePath) {
  log('main', 'read-document', { filePath })
  const content = await fs.readFile(filePath, 'utf8')
  const stats = await fs.stat(filePath)
  return { filePath, content, name: path.basename(filePath), modifiedAt: stats.mtimeMs }
}

ipcMain.handle('file:read', async (_event, filePath) => readDocument(filePath))

ipcMain.handle('file:save', async (_event, { filePath, content }) => {
  if (!filePath) return null
  await fs.writeFile(filePath, content, 'utf8')
  return { filePath, name: path.basename(filePath), savedAt: Date.now() }
})

ipcMain.handle('file:save-as', async (_event, { filePath, content, suggestedName }) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save Markdown document',
    defaultPath: filePath || suggestedName || 'Untitled.md',
    filters: [{ name: 'Markdown', extensions: ['md'] }, { name: 'Text', extensions: ['txt'] }],
  })
  if (result.canceled || !result.filePath) return null
  await fs.writeFile(result.filePath, content, 'utf8')
  return { filePath: result.filePath, name: path.basename(result.filePath), savedAt: Date.now() }
})

ipcMain.handle('file:reveal', (_event, filePath) => {
  if (filePath) shell.showItemInFolder(filePath)
})

function sessionFilePath() {
  return path.join(app.getPath('userData'), 'session.json')
}

ipcMain.handle('session:load', async () => {
  try {
    const raw = await fs.readFile(sessionFilePath(), 'utf8')
    const session = JSON.parse(raw)
    log('main', 'session:load', { documents: session?.documents?.length ?? 0, activeId: session?.activeId })
    return session
  } catch (error) {
    if (error.code === 'ENOENT') {
      log('main', 'session:load', { documents: 0, missing: true })
      return null
    }
    log('main', 'session:load failed', { message: error.message })
    throw error
  }
})

ipcMain.handle('session:save', async (_event, payload) => {
  const serialized = JSON.stringify(payload)
  if (Buffer.byteLength(serialized, 'utf8') > 25 * 1024 * 1024) {
    throw new Error('Session is too large to preserve safely')
  }
  log('main', 'session:save', { documents: payload?.documents?.length ?? 0, activeId: payload?.activeId })
  const target = sessionFilePath()
  const temporary = `${target}.tmp`
  await fs.writeFile(temporary, serialized, 'utf8')
  await fs.rename(temporary, target)
  return true
})

ipcMain.on('log:write', (_event, { scope, message, data }) => log(scope || 'renderer', message, data))

ipcMain.on('window:set-title', (_event, { name, dirty }) => {
  if (mainWindow) mainWindow.setTitle(`${dirty ? '● ' : ''}${name || 'Folio'} — Folio`)
})

ipcMain.handle('shell:open-external', async (_event, url) => {
  if (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('mailto:')) {
    await shell.openExternal(url)
  }
})

app.whenReady().then(() => {
  log('main', 'app-ready', { logFile: logFilePath(), queued: queuedPaths.length })
  createMenu()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
    else bringMainWindowForward()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
