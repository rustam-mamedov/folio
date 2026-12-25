import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createSandbox } from './app.js'

const PRELOAD = fileURLToPath(new URL('../../electron/preload.cjs', import.meta.url))
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

const HOSTILE = `# Hostile document

<script>window.hacked = true</script>
<img src="x" onerror="window.hacked = true">
<iframe src="https://example.com"></iframe>

[script](javascript:window.hacked=true) [file](file:///etc/hosts) [command](setup.command)
[web](https://example.com/page) [document](b.md)

![local](pixel.png) ![outside](file:///etc/hosts)

\`\`\`html
<img src="x" onerror="window.hacked = true">
\`\`\`
`

test('a hostile document cannot run code, leave the page or reach other files', async (context) => {
  const sandbox = await createSandbox(context, {
    'hostile.md': HOSTILE,
    'b.md': '# Second document',
    'pixel.png': PIXEL,
    'setup.command': 'echo hacked',
  })
  const { app, page } = await sandbox.launch({ open: ['hostile.md'] })
  await app.evaluate(({ shell }) => {
    globalThis.opened = []
    shell.openExternal = async (url) => void globalThis.opened.push(url)
  })
  const opened = () => app.evaluate(() => globalThis.opened)
  const document = page.locator('.markdown-body')
  await document.getByRole('heading', { name: 'Hostile document' }).waitFor()
  const address = page.url()

  await context.test('HTML is shown as text', async () => {
    assert.equal(await document.locator('script, iframe, [onerror]').count(), 0)
    assert.match(await document.innerText(), /<script>window\.hacked = true<\/script>/)
  })

  await context.test('local pictures load, but only as pictures', async () => {
    const widthOf = (name) => document.getByAltText(name).evaluate((image) => image.naturalWidth)
    await page.waitForFunction(() => document.querySelector('[alt=local]').naturalWidth === 1)
    assert.equal(await widthOf('outside'), 0)
  })

  await context.test('links never navigate the window', async () => {
    for (const name of ['script', 'file', 'command']) await document.getByText(name, { exact: true }).click()
    assert.deepEqual(await opened(), [])
    await document.getByRole('link', { name: 'web' }).click()
    assert.deepEqual(await opened(), ['https://example.com/page'])
    assert.equal(page.url(), address)
  })

  await context.test('the content security policy blocks inline code and network requests', async () => {
    const result = await page.evaluate(async () => {
      const script = window.document.createElement('script')
      script.textContent = 'window.hacked = true'
      window.document.body.append(script)
      const request = await fetch('https://example.com').then(
        () => 'sent',
        () => 'blocked',
      )
      return { request, hacked: window.hacked }
    })
    assert.deepEqual(result, { request: 'blocked', hacked: undefined })
  })

  await context.test('the page runs in the sandbox without Node.js or permissions', async () => {
    assert.equal(await page.evaluate(() => typeof require + typeof process), 'undefinedundefined')
    const pages = await app.evaluate(({ app: electronApp }) =>
      electronApp.getAppMetrics().filter(({ type }) => type === 'Tab'),
    )
    assert.deepEqual(
      pages.map(({ sandboxed }) => sandboxed),
      [true],
    )
    assert.equal(await page.evaluate(() => Notification.requestPermission()), 'denied')
    const camera = page.evaluate(() => navigator.mediaDevices.getUserMedia({ video: true }))
    await assert.rejects(camera, /NotAllowedError/)
  })

  await context.test('the page reads only files the user opened', async () => {
    const read = (filePath) =>
      page.evaluate(
        (value) =>
          window.folio.readFile(value).then(
            () => 'read',
            (error) => error.message,
          ),
        filePath,
      )
    assert.equal(await read(sandbox.pathOf('hostile.md')), 'read')
    assert.match(await read('/etc/hosts'), /no access/)
    assert.match(await read(sandbox.pathOf('b.md')), /no access/)
  })

  await context.test('the page cannot grant itself a file through the session', async () => {
    await page.evaluate(() => {
      const entry = { id: 'x', filePath: '/etc/hosts', fileName: 'hosts', name: 'hosts' }
      return window.folio.saveSession({ documents: [entry], recentFiles: [entry] })
    })
    const stored = JSON.parse(await readFile(sandbox.pathOf('profile/session.json'), 'utf8'))
    assert.deepEqual([stored.documents, stored.recentFiles], [[], []])
  })

  await context.test('another page gets no answer from the main process', async () => {
    const answer = await app.evaluate(
      async ({ BrowserWindow }, { preload, filePath }) => {
        const stranger = new BrowserWindow({ show: false, webPreferences: { preload } })
        await stranger.loadURL('about:blank')
        const request = `window.folio.readFile(${JSON.stringify(filePath)}).then(() => 'read', String)`
        const result = await stranger.webContents.executeJavaScript(request)
        stranger.destroy()
        return result
      },
      { preload: PRELOAD, filePath: sandbox.pathOf('hostile.md') },
    )
    assert.match(answer, /unknown page/)
  })

  await context.test('a link to another document opens it in a tab', async () => {
    await document.getByRole('link', { name: 'document' }).click()
    await document.getByRole('heading', { name: 'Second document' }).waitFor()
    assert.equal(await page.getByRole('tab').count(), 2)
  })
  await context.test('scripts in the page cannot navigate or open windows', async () => {
    // Last, because Playwright waits for the end of a navigation that never starts.
    await page.evaluate(() => {
      window.open('https://example.com/popup')
      window.open('file:///etc/hosts')
      location.href = 'https://example.com/navigation'
    })
    await page.waitForTimeout(300)
    assert.equal(page.url(), address)
    assert.equal(app.windows().length, 1)
    assert.deepEqual(await opened(), ['https://example.com/page', 'https://example.com/popup'])
  })
})
