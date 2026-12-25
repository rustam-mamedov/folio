import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { createFileAccess } from '../../electron/file-access.cjs'
import { createImageHandler } from '../../electron/local-images.cjs'

let folder
let documentPath
let request
before(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'folio-images-'))
  documentPath = path.join(folder, 'note.md')
  await fs.writeFile(path.join(folder, 'my chart.png'), 'png bytes')
  await fs.writeFile(path.join(folder, 'secret.txt'), 'secret')

  const access = createFileAccess()
  access.grant(documentPath)
  const handler = createImageHandler(access)
  request = (query) => handler({ url: `folio-image://local/?${new URLSearchParams(query)}` })
})
after(() => fs.rm(folder, { recursive: true }))

test('serves a picture next to an open document', async () => {
  const response = await request({ document: documentPath, source: 'my%20chart.png' })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'image/png')
  assert.equal(await response.text(), 'png bytes')
})

test('refuses other documents, other file types and other addresses', async () => {
  const status = async (query) => (await request(query)).status
  assert.equal(await status({ document: path.join(folder, 'other.md'), source: 'my%20chart.png' }), 403)
  assert.equal(await status({ document: documentPath, source: 'file:///etc/hosts' }), 403)
  assert.equal(await status({ document: documentPath, source: 'secret.txt' }), 415)
  assert.equal(await status({ document: documentPath, source: 'missing.png' }), 404)
  assert.equal(await status({}), 403)
})
