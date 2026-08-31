const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('folio', {
  openFile: () => ipcRenderer.invoke('file:open'),
  readFile: (filePath) => ipcRenderer.invoke('file:read', filePath),
  saveFile: (payload) => ipcRenderer.invoke('file:save', payload),
  saveFileAs: (payload) => ipcRenderer.invoke('file:save-as', payload),
  setDocumentTitle: (payload) => ipcRenderer.send('window:set-title', payload),
  openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),
  onMenuCommand: (callback) => {
    const listener = (_event, command) => callback(command)
    ipcRenderer.on('menu:command', listener)
    return () => ipcRenderer.removeListener('menu:command', listener)
  },
  onOpenPath: (callback) => {
    const listener = (_event, filePath) => callback(filePath)
    ipcRenderer.on('file:open-path', listener)
    return () => ipcRenderer.removeListener('file:open-path', listener)
  },
})
