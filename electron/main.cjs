const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { app, BrowserWindow, nativeTheme, protocol, session } = require('electron')
const { createFileAccess } = require('./file-access.cjs')
const { registerIpc } = require('./ipc.cjs')
const { IMAGE_SCHEME, createImageHandler } = require('./local-images.cjs')
const { log, openLog } = require('./logger.cjs')
const { createMenu } = require('./menu.cjs')
const { createSessionStore } = require('./session-store.cjs')
const { denyPermissions, lockDownWebContents } = require('./web-security.cjs')

const devServerUrl = !app.isPackaged && process.env.VITE_DEV_SERVER_URL
const APP_URL = devServerUrl
  ? new URL(devServerUrl).href
  : pathToFileURL(path.join(__dirname, '..', 'dist', 'index.html')).href

// Mirrors --rail-width and --toolbar-height in src/styles/tokens.css: the window
// buttons are centred in the top of the dark rail. Electron positions them by
// their bounding box, which grew in macOS 26 (Darwin 25) from 52×12 to 60×14 pt.
const RAIL_WIDTH = 76
const TOOLBAR_HEIGHT = 52
const WINDOW_BUTTONS =
  Number.parseInt(os.release(), 10) >= 25 ? { width: 60, height: 14 } : { width: 52, height: 12 }

// A development build must not share drafts with an installed copy of Folio.
if (!app.isPackaged && !app.commandLine.hasSwitch('user-data-dir')) {
  app.setPath('userData', `${app.getPath('userData')}-dev`)
}

const access = createFileAccess()
let mainWindow = null
let rendererReady = false

// Files from Finder and menu commands can arrive before there is a window, or
// while the page is still restoring its session. They wait here until the page
// says it is ready, so there is exactly one place where order is decided.
const undelivered = []

function deliver(channel, value) {
  if (rendererReady) {
    mainWindow.webContents.send(channel, value)
    return
  }
  undelivered.push([channel, value])
  if (app.isReady() && !mainWindow) createWindow()
}

function onRendererReady() {
  rendererReady = true
  log('window ready', { undelivered: undelivered.length })
  for (const [channel, value] of undelivered.splice(0)) mainWindow.webContents.send(channel, value)
}

function openFile(filePath) {
  log('open-file', { filePath, rendererReady })
  // A new window shows itself once it has something to paint.
  if (rendererReady) focusWindow()
  deliver('file:open-path', access.grant(filePath))
}

const WINDOWLESS_COMMANDS = new Set(['new', 'open', 'reopen-recent'])

function sendCommand(command) {
  if (mainWindow || WINDOWLESS_COMMANDS.has(command)) deliver('menu:command', command)
}

function focusWindow() {
  if (!mainWindow) return
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 860,
    minHeight: 620,
    title: 'Folio',
    titleBarStyle: 'hidden',
    trafficLightPosition: {
      x: Math.round((RAIL_WIDTH - WINDOW_BUTTONS.width) / 2),
      y: Math.round((TOOLBAR_HEIGHT - WINDOW_BUTTONS.height) / 2),
    },
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#171a16' : '#eeebe3',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  mainWindow = window
  rendererReady = false

  window.once('ready-to-show', focusWindow)
  window.on('closed', () => {
    mainWindow = null
    rendererReady = false
  })
  window.webContents.on('did-navigate', () => {
    rendererReady = false
  })
  window.webContents.on('console-message', ({ level, message }) => {
    if (level === 'error') log('page error', { message })
  })
  window.webContents.on('render-process-gone', (_event, { reason }) => {
    log('page crashed', { reason })
    // Drafts are stored continuously, so a reload brings them back. A page that
    // crashed while starting would only crash again.
    if (rendererReady && reason !== 'clean-exit') window.reload()
  })

  window.loadURL(APP_URL)
}

if (app.requestSingleInstanceLock()) {
  protocol.registerSchemesAsPrivileged([
    { scheme: IMAGE_SCHEME, privileges: { standard: true, secure: true } },
  ])

  app.on('open-file', (event, filePath) => {
    event.preventDefault()
    openFile(filePath)
  })
  app.on('second-instance', focusWindow)
  app.on('web-contents-created', (_event, contents) => lockDownWebContents(contents, APP_URL))
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.whenReady().then(() => {
    openLog(path.join(app.getPath('userData'), 'logs'))
    log('start', { version: app.getVersion() })
    denyPermissions(session.defaultSession)
    protocol.handle(IMAGE_SCHEME, createImageHandler(access))
    registerIpc({
      access,
      getWindow: () => mainWindow,
      onRendererReady,
      sessionStore: createSessionStore(path.join(app.getPath('userData'), 'session.json')),
    })
    createMenu(sendCommand)
    createWindow()
    app.on('activate', () => (mainWindow ? focusWindow() : createWindow()))
  })
} else {
  app.quit()
}
