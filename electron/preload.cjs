const { contextBridge, ipcRenderer } = require('electron')

const queuedOpenPaths = []
let openPathHandler = null

const trace = (message, data) => ipcRenderer.send('log:write', { scope: 'preload', message, data })

ipcRenderer.on('file:open-path', (_event, filePath) => {
  trace('file:open-path', { filePath, delivery: openPathHandler ? 'deliver' : 'queue' })
  if (openPathHandler) openPathHandler(filePath)
  else queuedOpenPaths.push(filePath)
})

contextBridge.exposeInMainWorld('folio', {
  openFiles: () => ipcRenderer.invoke('file:open'),
  readFile: (filePath) => ipcRenderer.invoke('file:read', filePath),
  saveFile: (payload) => ipcRenderer.invoke('file:save', payload),
  saveFileAs: (payload) => ipcRenderer.invoke('file:save-as', payload),
  revealFile: (filePath) => ipcRenderer.invoke('file:reveal', filePath),
  loadSession: () => ipcRenderer.invoke('session:load'),
  saveSession: (payload) => ipcRenderer.invoke('session:save', payload),
  setDocumentTitle: (payload) => ipcRenderer.send('window:set-title', payload),
  openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),
  onMenuCommand: (callback) => {
    const listener = (_event, command) => callback(command)
    ipcRenderer.on('menu:command', listener)
    return () => ipcRenderer.removeListener('menu:command', listener)
  },
  log: (message, data) => ipcRenderer.send('log:write', { scope: 'renderer', message, data }),
  onOpenPath: (callback) => {
    openPathHandler = callback
    const pending = queuedOpenPaths.splice(0)
    trace('onOpenPath registered', { flushing: pending.length })
    pending.forEach(callback)
    return () => {
      if (openPathHandler === callback) openPathHandler = null
    }
  },
})
