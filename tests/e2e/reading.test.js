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
  await page.getByRole('heading', { name: 'Section 60', exact: true }).waitFor()

  await context.test('the outline leads to a heading', async () => {
    await page.getByLabel('Headings').getByRole('button', { name: 'Section 40' }).click()
    await page.waitForFunction(() => {
      const target = window.document.querySelector('#section-40').getBoundingClientRect()
      return target.top > 0 && target.top < 300
    })
  })

  await context.test('scrolling does not rebuild the page', async () => {
    await pane.evaluate((element) => (element.querySelector('h1').isSameElement = true))
    await pane.evaluate((element) => element.scrollTo({ top: 200, behavior: 'instant' }))
    await page.waitForTimeout(100)
    assert.equal(await pane.evaluate((element) => element.querySelector('h1').isSameElement), true)
  })

  await context.test('the reading position survives a visit to another tab', async () => {
    const before = await scrollTop()
    await page.getByRole('tab', { name: 'other' }).click()
    await page.locator('.reader h1', { hasText: 'Other' }).waitFor()
    assert.equal(await scrollTop(), 0)
    await page.getByRole('tab', { name: 'long' }).click()
    await page.locator('#section-1').waitFor()
    assert.equal(await scrollTop(), before)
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

test('undo works after a visit to another tab', async (context) => {
  const sandbox = await createSandbox(context, { 'a.md': 'text', 'b.md': 'other' })
  const { app, page } = await sandbox.launch({ open: ['b.md', 'a.md'] })
  await page.locator('.reader', { hasText: 'text' }).waitFor()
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
