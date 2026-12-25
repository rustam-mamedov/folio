import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chooseMenuItem, createSandbox } from './app.js'

const LONG = Array.from(
  { length: 60 },
  (_, index) => `## Section ${index + 1}\n\nSome **im**portant text in section ${index + 1}.\n`,
).join('\n')

test('reading a long document', async (context) => {
  const sandbox = await createSandbox(context, { 'long.md': `# Long\n\n${LONG}`, 'other.md': '# Other' })
  const { app, page } = await sandbox.launch({ open: ['other.md', 'long.md'] })
  const pane = page.locator('.reader')
  const scrollTop = () => pane.evaluate((element) => element.scrollTop)
  /**
   * The scroll offset once it has not changed for ten frames. Folio scrolls smoothly and
   * remembers the place when a frame reports it, so a slow machine needs the wait.
   */
  const restingPlace = () =>
    pane.evaluate(async (element) => {
      let last = element.scrollTop
      for (let still = 0; still < 10; still += 1) {
        await new Promise(requestAnimationFrame)
        if (element.scrollTop !== last) still = 0
        last = element.scrollTop
      }
      return last
    })
  await page.getByRole('heading', { name: 'Section 60', exact: true }).waitFor()

  await context.test('the outline leads to a heading', async () => {
    await page.getByLabel('Headings').getByRole('button', { name: 'Section 40' }).click()
    await page.waitForFunction(() => {
      const target = window.document.querySelector('#section-40').getBoundingClientRect()
      return target.top > 0 && target.top < 300
    })
    await restingPlace()
  })

  await context.test('scrolling does not rebuild the page', async () => {
    await pane.evaluate((element) => (element.querySelector('h1').isSameElement = true))
    await pane.evaluate((element) => element.scrollTo({ top: 200, behavior: 'instant' }))
    await restingPlace()
    assert.equal(await pane.evaluate((element) => element.querySelector('h1').isSameElement), true)
  })

  await context.test('the reading position survives a visit to another tab', async () => {
    const before = await restingPlace()
    await page.getByRole('tab', { name: 'other' }).click()
    await page.locator('.reader h1', { hasText: 'Other' }).waitFor()
    assert.equal(await scrollTop(), 0)
    await page.getByRole('tab', { name: 'long' }).click()
    await page.locator('#section-1').waitFor()
    assert.equal(await restingPlace(), before)
  })

  await context.test('also with the find bar open', async () => {
    await chooseMenuItem(app, 'Find…')
    await page.getByRole('textbox', { name: 'Find in document' }).fill('section 1')
    await page.getByText('1 of 22').waitFor()
    await pane.evaluate((element) => element.scrollTo({ top: 3000, behavior: 'instant' }))
    const before = await restingPlace()
    assert.ok(before > 2000, `the page rests at ${before} pixels`)
    await page.getByRole('tab', { name: 'other' }).click()
    await page.locator('.reader h1', { hasText: 'Other' }).waitFor()
    await page.getByRole('tab', { name: 'long' }).click()
    await page.getByText('1 of 22').waitFor()
    const moved = Math.abs((await restingPlace()) - before)
    assert.ok(moved <= 1, `the page moved by ${moved} pixels`)
    await page.keyboard.press('Escape')
  })

  await context.test('search finds words that are partly bold', async () => {
    await chooseMenuItem(app, 'Find…')
    await page.getByRole('textbox', { name: 'Find in document' }).fill('IMPORTANT text in section 5')
    await page.getByText('1 of 11').waitFor()
    await page.keyboard.press('Enter')
    await page.getByText('2 of 11').waitFor()
    await page.waitForFunction(() => {
      const [range] = CSS.highlights.get('folio-find-current')
      const box = range.getBoundingClientRect()
      const pane = window.document.querySelector('.reader').getBoundingClientRect()
      return (
        range.toString() === 'important text in section 5' && box.top > pane.top && box.bottom < pane.bottom
      )
    })
    await page.keyboard.press('Escape')
    assert.equal(await page.evaluate(() => CSS.highlights.has('folio-find-match')), false)
  })
})

test('typing with the find bar open leaves the text and the cursor alone', async (context) => {
  const sandbox = await createSandbox(context, { 'a.md': 'alpha beta alpha' })
  const { app, page } = await sandbox.launch({ open: ['a.md'] })
  await page.getByText('alpha beta alpha').waitFor()
  await chooseMenuItem(app, 'Source Editor')
  await chooseMenuItem(app, 'Find…')
  await page.getByRole('textbox', { name: 'Find in document' }).fill('alpha')
  await page.getByText('1 of 2').waitFor()

  const editor = page.locator('.cm-content')
  await editor.press('Meta+ArrowDown')
  await page.keyboard.type(' and alpha again')
  assert.equal(await editor.innerText(), 'alpha beta alpha and alpha again')
  await page.getByText('1 of 3').waitFor()
})

test('a document that cannot be drawn opens as source, now and after a restart', async (context) => {
  const sandbox = await createSandbox(context, {
    'quotes.md': '>'.repeat(5000),
    'good.md': '# Good',
  })
  const editor = (page) => page.getByLabel('Markdown source')
  const { app, page } = await sandbox.launch({ open: ['good.md', 'quotes.md'] })
  await page.getByText('quotes.md cannot be shown as a page').waitFor()
  await editor(page).waitFor()
  await app.close()

  const second = await sandbox.launch()
  await editor(second.page).waitFor()
  await second.page.getByRole('tab', { name: 'good' }).click()
  await second.page.getByRole('heading', { name: 'Good', exact: true }).waitFor()
})

test('search copes with a hundred thousand matches', async (context) => {
  const sandbox = await createSandbox(context, { 'a.md': `${'e '.repeat(1000)}\n\n`.repeat(100) })
  const { app, page } = await sandbox.launch({ open: ['a.md'] })
  await page.locator('.reader', { hasText: 'e e e e' }).waitFor()
  await chooseMenuItem(app, 'Find…')
  await page.getByRole('textbox', { name: 'Find in document' }).fill('e')
  await page.getByText('1 of 100,000').waitFor()
})

test('the theme follows the system until another one is chosen', async (context) => {
  const sandbox = await createSandbox(context)
  const { page } = await sandbox.launch()
  const isTheme = (theme) =>
    page.waitForFunction((value) => window.document.documentElement.dataset.theme === value, theme)
  await page.emulateMedia({ colorScheme: 'dark' })
  await isTheme('dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await isTheme('light')

  await page.getByRole('button', { name: 'Dark theme' }).click()
  await isTheme('dark')
  await page.getByRole('button', { name: 'Light theme' }).click()
  await isTheme('light')
  await page.emulateMedia({ colorScheme: 'dark' })
  await isTheme('dark')
})

test('undo works after a visit to another tab', async (context) => {
  const sandbox = await createSandbox(context, { 'a.md': 'text', 'b.md': 'other' })
  const { app, page } = await sandbox.launch({ open: ['b.md', 'a.md'] })
  // Not just 'text': the welcome page, which is there first, has that word too.
  await page.locator('.reader p', { hasText: /^text$/ }).waitFor()
  await chooseMenuItem(app, 'Source Editor')
  const editor = page.locator('.cm-content')
  await editor.press('Meta+ArrowDown')
  await page.keyboard.type(' typed')
  await page.getByRole('tab', { name: 'b' }).click()
  await page.locator('.reader', { hasText: 'other' }).waitFor()
  await page.getByRole('tab', { name: 'a' }).click()
  assert.equal(await editor.innerText(), 'text typed')
  await editor.press('Meta+z')
  assert.equal(await editor.innerText(), 'text')
  await page.getByRole('button', { name: 'Saved', exact: true }).waitFor()
})
