// Takes the pictures for the README: `npm run build:web`, then
// `node scripts/screenshots.js [output folder]`.
//
// The app runs with a temporary profile and copies of docs/demo, so nothing of
// the person running it can end up in a picture.
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import electronPath from 'electron'
import { _electron } from 'playwright-core'
import { chooseMenuItem } from '../tests/e2e/app.js'

const fromRoot = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url))
const output = path.resolve(process.argv[2] ?? fromRoot('docs/images'))
const folder = await mkdtemp(path.join(tmpdir(), 'folio-screenshots-'))
const inFolder = (name) => path.join(folder, 'Documents', name)

const profile = path.join(folder, 'profile')

const WINDOW_SIZE = [1280, 830]

// Playwright sees the page, not the window around it. The rounded corners and
// the three buttons that macOS draws are added in the same places.
const PICTURE_STYLE = `
  html, body { background: transparent !important; }
  .app-shell { border-radius: 14px; overflow: hidden; }
  .toast { display: none !important; }
  .cm-cursor { display: none !important; }
  ::-webkit-scrollbar-thumb { background: transparent !important; }
`

function drawWindowButtons() {
  const buttons = document.createElement('div')
  buttons.style.cssText = 'position: fixed; left: 8px; top: 19px; display: flex; gap: 9px; z-index: 99'
  for (const colour of ['#ff5f57', '#febc2e', '#28c840']) {
    const button = document.createElement('i')
    button.style.cssText = `width: 14px; height: 14px; border-radius: 50%; background: ${colour}`
    buttons.append(button)
  }
  document.body.append(buttons)
}

const HOUR = 60 * 60 * 1000
const OPEN = [
  'Engineering/order-book-matching.md',
  'Engineering/adr-0014-idempotent-payments.md',
  'Releases/release-notes-2.4.md',
  'Kitchen/pour-over-coffee.md',
]
const EARLIER = [
  ['Engineering/postgres-locking-notes.md', 5],
  ['Engineering/on-call-handbook.md', 27],
  ['Kitchen/sourdough-schedule.md', 50],
  ['Reading/designing-data-intensive-apps.md', 74],
  ['Travel/kyoto-in-november.md', 170],
]

try {
  await mkdir(output, { recursive: true })
  await prepareDocuments()

  await takePictures('dark', async (page, app) => {
    await picture(page, 'reader')

    await openTab(page, 'order-book-matching')
    await scrollTo(page, 'The core loop')
    await picture(page, 'code')

    await openTab(page, 'release-notes-2.4')
    await chooseMenuItem(app, 'Find…')
    await page.getByPlaceholder('Find in document').fill('job')
    await picture(page, 'search')
    await page.keyboard.press('Escape')

    await openTab(page, 'adr-0014-idempotent-payments')
    await page.getByRole('button', { name: 'Source' }).click()
    await page.getByRole('navigation', { name: 'Headings' }).getByText('When we crash').click()
    await page.getByText('Support can see every attempt').click()
    await page.keyboard.press('Meta+ArrowRight')
    await page.keyboard.press('Enter')
    await page.keyboard.type('A key that comes back with a different body is reported instead of ')
    await page.keyboard.type('charged.')
    await page.locator('.cm-activeLine').evaluate((line) => {
      line.closest('.cm-scroller').scrollBy(0, line.getBoundingClientRect().top - 445)
    })
    await picture(page, 'source')
  })
  await takePictures('light', async (page) => {
    await openTab(page, 'pour-over-coffee')
    await scrollTo(page, 'The recipe')
    await picture(page, 'light')
  })
} finally {
  await rm(folder, { recursive: true, force: true, maxRetries: 5 })
}

async function prepareDocuments() {
  for (const name of OPEN) await cp(fromRoot(`docs/demo/${path.basename(name)}`), inFolder(name))
  await cp(fromRoot('docs/demo/images'), inFolder('Engineering/images'), { recursive: true })
}

/** Folio saves its session on the way out, so every start needs a fresh one. */
async function prepareProfile() {
  await mkdir(profile, { recursive: true })
  await writeFile(
    path.join(profile, 'session.json'),
    JSON.stringify({
      documents: OPEN.map((name) => ({ id: name, filePath: inFolder(name), mode: 'reader' })),
      activeId: OPEN[0],
      recentFiles: EARLIER.map(([name, hoursAgo]) => ({
        filePath: inFolder(name),
        name: path.basename(name),
        lastOpened: new Date(Date.now() - hoursAgo * HOUR).toISOString(),
      })),
      libraryOpen: true,
      outlineOpen: true,
    }),
  )
}

/** Starts Folio with the prepared profile and hands the window to `take`. */
async function takePictures(theme, take) {
  await prepareProfile()
  const app = await _electron.launch({
    executablePath: electronPath,
    args: [fromRoot('tests/e2e/quiet-main.cjs'), `--user-data-dir=${profile}`],
    colorScheme: theme,
  })
  try {
    const page = await app.firstWindow()
    page.setDefaultTimeout(5000)
    await app.evaluate(({ BrowserWindow }, [width, height]) => {
      BrowserWindow.getAllWindows()[0].setContentSize(width, height)
    }, WINDOW_SIZE)
    await page.locator('.markdown-body').first().waitFor()
    await page.addStyleTag({ content: PICTURE_STYLE })
    await page.evaluate(drawWindowButtons)
    await take(page, app)
  } finally {
    app.process().kill('SIGKILL')
  }
}

async function picture(page, name) {
  await page.mouse.move(0, 0)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400) // Transitions and lazy images.
  await page.screenshot({ path: path.join(output, `${name}.png`), omitBackground: true })
  console.log(`${name}.png`)
}

function openTab(page, name) {
  return page.getByRole('tab', { name }).click()
}

function scrollTo(page, heading) {
  return page.getByRole('heading', { name: heading }).evaluate((element) => {
    element.scrollIntoView({ behavior: 'instant', block: 'start' })
  })
}
