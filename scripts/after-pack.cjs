const { execFileSync } = require('node:child_process')
const path = require('node:path')

module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return

  const productName = context.packager.appInfo.productFilename
  const appPath = path.join(context.appOutDir, `${productName}.app`)

  // Keep local and CI artifacts internally consistent even when a paid
  // Developer ID certificate is unavailable. electron-builder will replace
  // this ad-hoc signature later when a real signing identity is configured.
  execFileSync('/usr/bin/xattr', ['-cr', appPath], { stdio: 'inherit' })
  execFileSync('/usr/bin/codesign', [
    '--force',
    '--deep',
    '--sign', '-',
    '--timestamp=none',
    appPath,
  ], { stdio: 'inherit' })
}
