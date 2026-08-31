const { contextBridge, ipcRenderer } = require('electron')

const queuedOpenPaths = []
let openPathHandler = null

ipcRenderer.on('file:open-path', (_event, filePath) => {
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
  onOpenPath: (callback) => {
    openPathHandler = callback
    queuedOpenPaths.splice(0).forEach(callback)
    return () => {
      if (openPathHandler === callback) openPathHandler = null
    }
  },
})
