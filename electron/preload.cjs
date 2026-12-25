// The complete API between the page and the main process, as window.folio.
// The page has no other way to reach the system.
const { contextBridge, ipcRenderer } = require('electron')

async function invoke(channel, ...args) {
  try {
    return await ipcRenderer.invoke(channel, ...args)
  } catch (error) {
    // Electron prefixes the message with the channel name, which means nothing
    // to the person reading it.
    throw new Error(error.message.replace(/^Error invoking remote method '[^']*': (?:\w*Error: )?/, ''))
  }
}

function subscribe(channel, callback) {
  const listener = (_event, value) => callback(value)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

contextBridge.exposeInMainWorld('folio', {
  chooseFiles: () => invoke('file:open'),
  readFile: (filePath) => invoke('file:read', filePath),
  openLink: (documentPath, href) => invoke('file:open-link', documentPath, href),
  saveFile: (payload) => invoke('file:save', payload),
  saveFileAs: (payload) => invoke('file:save-as', payload),
  revealFile: (filePath) => invoke('file:reveal', filePath),
  confirmClose: (name) => invoke('document:confirm-close', name),

  loadSession: () => invoke('session:load'),
  setSessionAside: () => invoke('session:set-aside'),
  saveSession: (session) => invoke('session:save', session),
  saveSessionNow: (session) => ipcRenderer.sendSync('session:save-now', session),

  setTitle: (title) => invoke('window:set-title', title),
  showAbout: () => invoke('app:about'),
  openExternal: (url) => invoke('shell:open-external', url),

  /** Tells the main process that queued files and menu commands can be delivered. */
  ready: () => invoke('window:ready'),
  onMenuCommand: (callback) => subscribe('menu:command', callback),
  onOpenPath: (callback) => subscribe('file:open-path', callback),
})
