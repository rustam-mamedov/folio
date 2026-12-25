import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import electronPath from 'electron'
import { _electron } from 'playwright-core'

const quietMain = fileURLToPath(new URL('quiet-main.cjs', import.meta.url))

/**
 * A temporary folder with files and a profile, and a way to start the built app
 * with them (`npm run build:web` first). Everything is removed after the test.
 *
 * @param {import('node:test').TestContext} context
 * @param {Record<string, string | Buffer>} files
 */
export async function createSandbox(context, files = {}) {
  const folder = await mkdtemp(path.join(tmpdir(), 'folio-e2e-'))
  const running = new Set()
  context.after(async () => {
    for (const app of running) app.process().kill('SIGKILL')
    await rm(folder, { recursive: true, force: true, maxRetries: 5 })
  })

  const pathOf = (name) => path.join(folder, name)
  for (const [name, content] of Object.entries(files)) await writeFile(pathOf(name), content)

  return {
    pathOf,
    /** Starts Folio. `open` lists files that Finder asks for before the window is ready. */
    async launch({ open = [] } = {}) {
      const app = await _electron.launch({
        executablePath: electronPath,
        // A build machine has no camera, and without one the page is refused for the wrong reason.
        args: [quietMain, `--user-data-dir=${pathOf('profile')}`, '--use-fake-device-for-media-stream'],
      })
      running.add(app)
      app.on('close', () => running.delete(app))
      await openFromFinder(app, open.map(pathOf))
      return { app, page: await readyWindow(app) }
    },
  }
}

export async function readyWindow(app) {
  const page = app.windows()[0] ?? (await app.waitForEvent('window'))
  // Generous on purpose: drawing a hundred thousand highlights takes a build machine more than five seconds.
  page.setDefaultTimeout(15_000)
  await page.locator('.app-shell').waitFor()
  return page
}

/** Waits until a file exists and its text matches the pattern. */
export async function waitForFile(filePath, pattern) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const text = await readFile(filePath, 'utf8').catch(() => '')
    if (pattern.test(text)) return
    await setTimeout(50)
  }
  throw new Error(`${path.basename(filePath)} never matched ${pattern}`)
}

/** What macOS does when files are opened in Finder. */
export function openFromFinder(app, filePaths) {
  return app.evaluate(({ app: electronApp }, paths) => {
    for (const filePath of paths) electronApp.emit('open-file', { preventDefault() {} }, filePath)
  }, filePaths)
}

/** For Folio's own commands. Items with a role are carried out by macOS itself. */
export function chooseMenuItem(app, label) {
  return app.evaluate(({ Menu }, wanted) => {
    const items = Menu.getApplicationMenu().items.flatMap((item) => item.submenu.items)
    items.find((item) => item.label === wanted).click()
  }, label)
}

export const closeWindow = (app) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())

/** Answers native dialogs, which a test cannot click. Message boxes take the label of a button. */
export function answerDialogs(app, { buttons = [], savePaths = [] }) {
  return app.evaluate(
    ({ dialog }, answers) => {
      dialog.showMessageBox = async (_window, options) => ({
        response: options.buttons.indexOf(answers.buttons.shift()),
      })
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: answers.savePaths.shift() })
    },
    { buttons, savePaths },
  )
}
