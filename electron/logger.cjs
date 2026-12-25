// A small append-only log of start-up and file events in <userData>/logs/folio.log.
// It is always on because the interesting problems (a cold launch from Finder, a
// damaged session) happen before anyone could enable a debug flag. It contains
// file names, never document text, and it never leaves the Mac.
const fs = require('node:fs')
const path = require('node:path')

const MAX_BYTES = 1024 * 1024
let logFile = null
/** A file from Finder can arrive before Electron knows where the log belongs. */
let early = []

/** Starts the log, keeping one previous generation once the file grows past 1 MB. */
function openLog(directory) {
  try {
    fs.mkdirSync(directory, { recursive: true })
    const target = path.join(directory, 'folio.log')
    const size = fs.statSync(target, { throwIfNoEntry: false })?.size ?? 0
    if (size > MAX_BYTES) fs.renameSync(target, `${target}.1`)
    logFile = target
    append(early.join(''))
  } catch (error) {
    console.error('Folio could not open its log file:', error.message)
  }
  early = null
}

function log(message, data) {
  const line = `${new Date().toISOString()} ${message}${data ? ` ${JSON.stringify(data)}` : ''}\n`
  if (early) early.push(line)
  else if (logFile) append(line)
}

function append(text) {
  try {
    fs.appendFileSync(logFile, text)
  } catch {
    // Logging must never get in the way of the document.
  }
}

module.exports = { log, openLog }
