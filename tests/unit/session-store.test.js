import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { createSessionStore } from '../../electron/session-store.cjs'

let folder
let filePath
let store
beforeEach(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'folio-session-'))
  filePath = path.join(folder, 'session.json')
  store = createSessionStore(filePath)
})
afterEach(() => fs.rm(folder, { recursive: true }))

test('the first launch has no session', () => {
  assert.equal(store.load(), null)
})

test('a stored session can be loaded again', async () => {
  await store.save({ activeId: 'a' })
  assert.deepEqual(store.load(), { activeId: 'a' })
  store.saveSync({ activeId: 'b' })
  assert.deepEqual(store.load(), { activeId: 'b' })
  assert.deepEqual(await fs.readdir(folder), ['session.json'])
})

test('a slow save never replaces a newer one', async () => {
  const drafts = 'x'.repeat(5_000_000)
  const slow = store.save({ activeId: 'old', drafts })
  store.saveSync({ activeId: 'new' })
  await slow
  assert.deepEqual(store.load(), { activeId: 'new' })
})

test('a session set aside is not overwritten by the next save', async () => {
  await fs.writeFile(filePath, '{"documents":[{"content":"my only co')
  assert.throws(() => store.load())
  const name = store.setAside()
  assert.match(name, /^session\.damaged-\d+\.json$/)
  await store.save({ activeId: 'a' })
  assert.match(await fs.readFile(path.join(folder, name), 'utf8'), /my only co/)
  assert.deepEqual(store.load(), { activeId: 'a' })
})
