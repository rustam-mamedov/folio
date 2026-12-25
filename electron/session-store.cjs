// session.json holds the open tabs, the recent files and, most importantly, the
// text of unsaved drafts, so it is treated like user data and not like a cache.
const { randomUUID } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

function createSessionStore(filePath) {
  let latestSave = 0
  const temporaryPath = () => `${filePath}.${randomUUID()}.tmp`

  function load() {
    try {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'))
    } catch (error) {
      if (error.code === 'ENOENT') return null
      throw error
    }
  }

  /**
   * Moves away a session that could not be restored, because the next save would
   * overwrite it. Drafts can still be recovered from the file by hand.
   */
  function setAside() {
    const kept = filePath.replace(/\.json$/, `.damaged-${Date.now()}.json`)
    fs.renameSync(filePath, kept)
    return path.basename(kept)
  }

  async function save(session) {
    const number = ++latestSave
    const temporary = temporaryPath()
    try {
      await fs.promises.writeFile(temporary, JSON.stringify(session), { flush: true })
      // A newer save may have finished while this one was writing.
      if (number === latestSave) fs.renameSync(temporary, filePath)
    } finally {
      fs.rmSync(temporary, { force: true })
    }
  }

  /** Blocks until the session is on disk. Used once, while the window closes. */
  function saveSync(session) {
    latestSave += 1
    const temporary = temporaryPath()
    try {
      fs.writeFileSync(temporary, JSON.stringify(session), { flush: true })
      fs.renameSync(temporary, filePath)
    } finally {
      fs.rmSync(temporary, { force: true })
    }
  }

  return { load, save, saveSync, setAside }
}

module.exports = { createSessionStore }
