// Limits on what the page may do. Documents come from anywhere, so the page is
// treated as untrusted even though it only ever loads the bundled app.
// The Content-Security-Policy lives in vite.config.js.
const { shell } = require('electron')
const { isExternalUrl } = require('./links.cjs')

async function openExternal(url) {
  if (isExternalUrl(url)) await shell.openExternal(url)
}

function lockDownWebContents(contents, appUrl) {
  // The app is a single page. Anything else is a link that must open in the
  // browser or not at all. Reloading the page itself stays possible for Vite.
  contents.on('will-frame-navigate', (event) => {
    if (event.url !== appUrl) event.preventDefault()
  })
  contents.on('will-attach-webview', (event) => event.preventDefault())
  contents.setWindowOpenHandler(({ url }) => {
    openExternal(url)
    return { action: 'deny' }
  })
}

function denyPermissions(session) {
  session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  session.setPermissionCheckHandler(() => false)
}

module.exports = { denyPermissions, lockDownWebContents, openExternal }
