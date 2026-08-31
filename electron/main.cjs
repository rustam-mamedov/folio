const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

let mainWindow = null
let queuedPath = null

if (process.platform === 'darwin') {
  app.on('open-file', (event, filePath) => {
    event.preventDefault()
    if (mainWindow?.webContents) mainWindow.webContents.send('file:open-path', filePath)
    else queuedPath = filePath
  })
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
        { label: 'Open…', accelerator: 'CmdOrCtrl+O', click: () => sendCommand('open') },
        { label: 'Close Document', accelerator: 'CmdOrCtrl+W', click: () => sendCommand('close') },
        { type: 'separator' },
        { label: 'Save', accelerator: 'CmdOrCtrl+S', click: () => sendCommand('save') },
        { label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: () => sendCommand('save-as') },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' }, { role: 'redo' }, { type: 'separator' },
        { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { label: 'Reader', accelerator: 'CmdOrCtrl+1', click: () => sendCommand('reader') },
        { label: 'Source Editor', accelerator: 'CmdOrCtrl+2', click: () => sendCommand('editor') },
        { label: 'Toggle Outline', accelerator: 'CmdOrCtrl+Shift+O', click: () => sendCommand('outline') },
        { type: 'separator' },
        { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' },
        { type: 'separator' }, { role: 'togglefullscreen' },
      ],
    },
    {
      role: 'windowMenu',
      submenu: [{ role: 'minimize' }, { role: 'zoom' }, { type: 'separator' }, { role: 'front' }],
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
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 860,
    minHeight: 620,
    title: 'Folio',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 18 },
    vibrancy: 'under-window',
    visualEffectState: 'active',
    backgroundColor: '#f4f1e9',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.once('ready-to-show', () => mainWindow.show())
  mainWindow.on('closed', () => { mainWindow = null })

  if (process.env.VITE_DEV_SERVER_URL) mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
  else mainWindow.loadURL(pathToFileURL(path.join(__dirname, '..', 'dist', 'index.html')).toString())

  mainWindow.webContents.once('did-finish-load', () => {
    if (queuedPath) {
      mainWindow.webContents.send('file:open-path', queuedPath)
      queuedPath = null
    }
  })
}

ipcMain.handle('file:open', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open a Markdown document',
    properties: ['openFile'],
    filters: [
      { name: 'Markdown', extensions: ['md', 'markdown', 'mdown', 'mkd', 'txt'] },
      { name: 'All files', extensions: ['*'] },
    ],
  })
  if (result.canceled || !result.filePaths[0]) return null
  return readDocument(result.filePaths[0])
})

async function readDocument(filePath) {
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

ipcMain.handle('file:save-as', async (_event, { filePath, content }) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save Markdown document',
    defaultPath: filePath || 'Untitled.md',
    filters: [{ name: 'Markdown', extensions: ['md'] }, { name: 'Text', extensions: ['txt'] }],
  })
  if (result.canceled || !result.filePath) return null
  await fs.writeFile(result.filePath, content, 'utf8')
  return { filePath: result.filePath, name: path.basename(result.filePath), savedAt: Date.now() }
})

ipcMain.on('window:set-title', (_event, { name, dirty }) => {
  if (mainWindow) mainWindow.setTitle(`${dirty ? '● ' : ''}${name || 'Folio'} — Folio`)
})

ipcMain.handle('shell:open-external', async (_event, url) => {
  if (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('mailto:')) {
    await shell.openExternal(url)
  }
})

app.whenReady().then(() => {
  createMenu()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
