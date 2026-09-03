const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const Module = require('node:module')
const path = require('node:path')
const test = require('node:test')

test('Finder recreates a closed window and delivers the file after the renderer is ready', {
  skip: process.platform !== 'darwin',
}, async () => {
  class MockApp extends EventEmitter {
    ready = false

    whenReady() {
      this.ready = true
      return Promise.resolve()
    }

    isReady() {
      return this.ready
    }
  }

  class MockWebContents extends EventEmitter {
    destroyed = false
    sent = []

    isDestroyed() {
      return this.destroyed
    }

    send(...message) {
      this.sent.push(message)
    }

    setWindowOpenHandler() {}
  }

  class MockBrowserWindow extends EventEmitter {
    static instances = []

    constructor() {
      super()
      this.destroyed = false
      this.focused = false
      this.shown = false
      this.webContents = new MockWebContents()
      MockBrowserWindow.instances.push(this)
    }

    static getAllWindows() {
      return this.instances.filter((window) => !window.destroyed)
    }

    isDestroyed() { return this.destroyed }
    isMinimized() { return false }
    focus() { this.focused = true }
    show() { this.shown = true }
    loadURL() { return Promise.resolve() }
  }

  const app = new MockApp()
  const electron = {
    app,
    BrowserWindow: MockBrowserWindow,
    dialog: { showOpenDialog() {}, showSaveDialog() {} },
    ipcMain: { handle() {}, on() {} },
    Menu: { buildFromTemplate: (template) => template, setApplicationMenu() {} },
    shell: { openExternal() {}, showItemInFolder() {} },
  }
  const originalLoad = Module._load
  Module._load = function load(request, parent, isMain) {
    if (request === 'electron') return electron
    if (request === './logger.cjs' && parent?.filename.endsWith(`${path.sep}electron${path.sep}main.cjs`)) {
      return { log() {}, logFilePath: () => '/tmp/folio-test.log' }
    }
    return originalLoad.call(this, request, parent, isMain)
  }

  try {
    require('../electron/main.cjs')
  } finally {
    Module._load = originalLoad
  }
  await new Promise((resolve) => setImmediate(resolve))

  const firstWindow = MockBrowserWindow.instances[0]
  assert.ok(firstWindow)
  firstWindow.destroyed = true
  firstWindow.emit('closed')

  const filePath = '/tmp/Finder document.md'
  let prevented = false
  app.emit('open-file', { preventDefault: () => { prevented = true } }, filePath)

  const reopenedWindow = MockBrowserWindow.instances[1]
  assert.equal(prevented, true)
  assert.ok(reopenedWindow, 'opening a file should recreate the closed window')
  assert.deepEqual(reopenedWindow.webContents.sent, [], 'the path must wait for the renderer')

  app.emit('open-file', { preventDefault() {} }, filePath)
  reopenedWindow.webContents.emit('did-start-loading')
  reopenedWindow.webContents.emit('did-finish-load')

  assert.deepEqual(reopenedWindow.webContents.sent, [['file:open-path', filePath]])
  assert.equal(reopenedWindow.shown, true)
  assert.equal(reopenedWindow.focused, true)

  app.emit('open-file', { preventDefault() {} }, filePath)
  assert.deepEqual(reopenedWindow.webContents.sent, [
    ['file:open-path', filePath],
    ['file:open-path', filePath],
  ], 'a ready renderer should receive subsequent Finder opens immediately')
})
