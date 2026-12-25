import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { test } from 'node:test'
import {
  answerDialogs,
  chooseMenuItem,
  closeWindow,
  createSandbox,
  openFromFinder,
  readyWindow,
} from './app.js'

const tabs = (page) => page.locator('.library-row:not(.recent-row) strong').allTextContents()
const savedButton = (page) => page.getByRole('button', { name: 'Saved', exact: true })
const heading = (page, name) => page.getByRole('heading', { name, level: 1 }).last()

test('files opened in Finder before, after and without a window', async (context) => {
  const sandbox = await createSandbox(context, { 'a.md': '# First', 'b.md': '# Second', 'c.md': '# Third' })
  const { app, page } = await sandbox.launch({ open: ['a.md', 'b.md'] })
  await heading(page, 'Second').waitFor()
  assert.deepEqual(await tabs(page), ['a', 'b'])

  await openFromFinder(app, [sandbox.pathOf('a.md')])
  await heading(page, 'First').waitFor()
  assert.deepEqual(await tabs(page), ['a', 'b'])

  await Promise.all([page.waitForEvent('close'), closeWindow(app)])
  await openFromFinder(app, [sandbox.pathOf('c.md')])
  const reopened = await readyWindow(app)
  await heading(reopened, 'Third').waitFor()
  assert.deepEqual(await tabs(reopened), ['a', 'b', 'c'])
})

test('quitting with unsaved text neither asks nor loses it', async (context) => {
  const sandbox = await createSandbox(context, { 'a.md': '# Saved text\n' })
  const first = await sandbox.launch({ open: ['a.md'] })
  await heading(first.page, 'Saved text').waitFor()
  await chooseMenuItem(first.app, 'Source Editor')
  await first.page.locator('.cm-content').press('Meta+ArrowDown')
  await first.page.keyboard.type('a draft')
  await chooseMenuItem(first.app, 'New Document')
  await first.page.getByLabel('Markdown source').pressSequentially('never saved')
  await first.app.close()
  assert.equal(await readFile(sandbox.pathOf('a.md'), 'utf8'), '# Saved text\n')

  const second = await sandbox.launch()
  assert.deepEqual(await tabs(second.page), ['a', 'Untitled'])
  assert.equal(await second.page.locator('.cm-content').innerText(), 'never saved')
  await second.page.getByRole('tab', { name: 'a' }).click()
  await second.page.getByText('a draft').waitFor()
})

test('saving writes the file, keeps its line endings and asks before overwriting', async (context) => {
  const sandbox = await createSandbox(context, { 'a.md': 'one\r\ntwo\r\n' })
  const { app, page } = await sandbox.launch({ open: ['a.md'] })
  const onDisk = () => readFile(sandbox.pathOf('a.md'), 'utf8')
  await page.locator('.reader', { hasText: 'one' }).waitFor()

  await chooseMenuItem(app, 'Source Editor')
  await page.locator('.cm-content').press('Meta+ArrowDown')
  await page.keyboard.type('three')
  await chooseMenuItem(app, 'Save')
  await savedButton(page).waitFor()
  assert.equal(await onDisk(), 'one\r\ntwo\r\nthree')

  await page.keyboard.type(' four')
  await writeFile(sandbox.pathOf('a.md'), 'written by git')
  await answerDialogs(app, { buttons: ['Cancel', 'Overwrite'] })
  await page.getByRole('button', { name: 'Save ⌘S' }).click()
  await page.waitForTimeout(200)
  assert.equal(await onDisk(), 'written by git')
  await page.getByRole('button', { name: 'Save ⌘S' }).click()
  await savedButton(page).waitFor()
  assert.equal(await onDisk(), 'one\r\ntwo\r\nthree four')
})

test('a new document is saved under the chosen name', async (context) => {
  const sandbox = await createSandbox(context)
  const { app, page } = await sandbox.launch()
  await chooseMenuItem(app, 'New Document')
  await page.locator('.cm-content').pressSequentially('# Plan')
  await answerDialogs(app, { savePaths: [sandbox.pathOf('plan.md')] })
  await chooseMenuItem(app, 'Save')
  await savedButton(page).waitFor()
  assert.equal(await readFile(sandbox.pathOf('plan.md'), 'utf8'), '# Plan')
  assert.deepEqual(await tabs(page), ['plan'])
})

test('a file changed by another program is reloaded when the window gets focus', async (context) => {
  const sandbox = await createSandbox(context, { 'a.md': '# Before' })
  const { page } = await sandbox.launch({ open: ['a.md'] })
  await heading(page, 'Before').waitFor()
  await writeFile(sandbox.pathOf('a.md'), '# After')
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await heading(page, 'After').waitFor()
})
