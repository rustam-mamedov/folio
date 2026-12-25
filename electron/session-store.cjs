// session.json holds the open tabs, the recent files and, most importantly, the
// text of unsaved drafts, so it is treated like user data and not like a cache.
const { randomUUID } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

function createSessionStore(filePath) {
  let latestSave = 0
  const temporaryPath = () => `${filePath}.${randomUUID()}.tmp`

  function load() {
    let raw
    try {
      raw = fs.readFileSync(filePath, 'utf8')
    } catch (error) {
      if (error.code === 'ENOENT') return null
      throw error
    }
    try {
      return JSON.parse(raw)
    } catch {
      // The next save would overwrite the file. Move it aside: drafts can still
      // be recovered from a damaged copy by hand.
      const copy = filePath.replace(/\.json$/, `.damaged-${Date.now()}.json`)
      fs.renameSync(filePath, copy)
      throw new Error(`The previous session is damaged. A copy was kept as ${path.basename(copy)}`)
    }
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

  return { load, save, saveSync }
}

module.exports = { createSessionStore }
