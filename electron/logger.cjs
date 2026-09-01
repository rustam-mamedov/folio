// Append-only trace log shared by the main process, the preload bridge and the
// renderer. Startup bugs here are ordering bugs — an `open-file` from Finder, a
// window load and an async session restore all race — and they are invisible
// without timestamps from all three sides in one file.
//
//   ~/Library/Application Support/folio-md/logs/folio.log
//
// Kept always-on: the races only reproduce on a cold launch, which is exactly
// when a debug flag would not have been set. The file rotates at 1 MB (one
// previous generation is kept) so it cannot grow without bound.
const fs = require('node:fs')
const path = require('node:path')
const { app } = require('electron')

const MAX_BYTES = 1024 * 1024
const started = Date.now()
let handle = null
let logPath = null

function resolvePath() {
  if (!logPath) logPath = path.join(app.getPath('userData'), 'logs', 'folio.log')
  return logPath
}

function open() {
  if (handle) return handle
  try {
    const target = resolvePath()
    fs.mkdirSync(path.dirname(target), { recursive: true })
    const size = fs.statSync(target, { throwIfNoEntry: false })?.size ?? 0
    if (size > MAX_BYTES) fs.renameSync(target, `${target}.1`)
    handle = fs.createWriteStream(target, { flags: 'a' })
  } catch {
    handle = null
  }
  return handle
}

function format(value) {
  if (value === undefined) return ''
  try {
    return ` ${JSON.stringify(value)}`
  } catch {
    return ` ${String(value)}`
  }
}

// `scope` names the side the line came from (main / preload / renderer) so a
// single grep reconstructs the ordering across processes.
function log(scope, message, data) {
  const stamp = new Date().toISOString()
  const elapsed = String(Date.now() - started).padStart(6)
  const line = `${stamp} +${elapsed}ms [${scope}] ${message}${format(data)}`
  console.log(line)
  open()?.write(`${line}\n`)
}

module.exports = { log, logFilePath: resolvePath }
