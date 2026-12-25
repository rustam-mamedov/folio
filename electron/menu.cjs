const { Menu, shell } = require('electron')

function createMenu(sendCommand) {
  const command = (label, accelerator, name) => ({ label, accelerator, click: () => sendCommand(name) })
  const separator = { type: /** @type {const} */ ('separator') }

  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: 'Folio',
        submenu: [
          { role: 'about', label: 'About Folio' },
          separator,
          { role: 'hide', label: 'Hide Folio' },
          { role: 'hideOthers' },
          { role: 'unhide' },
          separator,
          { role: 'quit', label: 'Quit Folio' },
        ],
      },
      {
        label: 'File',
        submenu: [
          command('New Document', 'Cmd+N', 'new'),
          command('Open…', 'Cmd+O', 'open'),
          command('Reopen Recent Document', 'Cmd+Shift+T', 'reopen-recent'),
          separator,
          command('Close Document', 'Cmd+W', 'close'),
          { role: 'close', label: 'Close Window', accelerator: 'Cmd+Shift+W' },
          separator,
          command('Save', 'Cmd+S', 'save'),
          command('Save As…', 'Cmd+Shift+S', 'save-as'),
          command('Save All', 'Cmd+Alt+S', 'save-all'),
        ],
      },
      {
        label: 'Edit',
        submenu: [
          { role: 'undo' },
          { role: 'redo' },
          separator,
          { role: 'cut' },
          { role: 'copy' },
          { role: 'paste' },
          { role: 'selectAll' },
          separator,
          command('Find…', 'Cmd+F', 'find'),
          command('Find Next', 'Cmd+G', 'find-next'),
          command('Find Previous', 'Cmd+Shift+G', 'find-previous'),
        ],
      },
      {
        label: 'View',
        submenu: [
          command('Reader', 'Cmd+1', 'reader'),
          command('Source Editor', 'Cmd+2', 'editor'),
          command('Toggle Library', 'Cmd+Shift+L', 'library'),
          command('Toggle Outline', 'Cmd+Shift+O', 'outline'),
          separator,
          { role: 'zoomIn' },
          { role: 'zoomOut' },
          { role: 'resetZoom' },
          separator,
          { role: 'togglefullscreen' },
        ],
      },
      {
        role: 'windowMenu',
        submenu: [
          command('Next Document', 'Ctrl+Tab', 'next-tab'),
          command('Previous Document', 'Ctrl+Shift+Tab', 'previous-tab'),
          separator,
          { role: 'minimize' },
          { role: 'zoom' },
          separator,
          { role: 'front' },
        ],
      },
      {
        role: 'help',
        submenu: [
          {
            label: 'Markdown Guide',
            click: () => shell.openExternal('https://www.markdownguide.org/basic-syntax/'),
          },
        ],
      },
    ]),
  )
}

module.exports = { createMenu }
