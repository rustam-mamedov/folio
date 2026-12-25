// Runs the real app without taking over the desktop: no Dock icon, no focus.
// It refuses to start without a profile of its own, because the default one
// belongs to the installed app and holds somebody's documents.
const { app, BrowserWindow } = require('electron')

if (!app.commandLine.hasSwitch('user-data-dir')) {
  throw new Error('Pass --user-data-dir: tests must not touch the profile of an installed Folio')
}

app.setActivationPolicy?.('accessory')
BrowserWindow.prototype.show = BrowserWindow.prototype.showInactive
BrowserWindow.prototype.focus = () => {}

require('../../electron/main.cjs')
