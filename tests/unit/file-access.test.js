import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { createFileAccess } from '../../electron/file-access.cjs'

let access
beforeEach(() => {
  access = createFileAccess()
})

test('only granted files are accessible', () => {
  assert.throws(() => access.assert('/etc/hosts'), /no access/)
  assert.throws(() => access.assert(undefined), /no access/)
  access.grant('/notes/a.md')
  assert.equal(access.assert('/notes/a.md'), '/notes/a.md')
  assert.equal(access.has('/notes/../notes/a.md'), false)
})

test('a stored session grants the files it refers to', () => {
  access.grantSession({
    documents: [{ filePath: '/a.md' }, { filePath: null }],
    recentFiles: [{ filePath: '/b.md' }],
  })
  assert.ok(access.has('/a.md') && access.has('/b.md'))
})

test('a malformed session grants nothing', () => {
  for (const session of [null, {}, { documents: 'x', recentFiles: [null, 1, { filePath: 1 }] }]) {
    access.grantSession(session)
  }
  assert.equal(access.has('/a.md'), false)
})

test('the page cannot smuggle a file into the stored session', () => {
  access.grant('/a.md')
  const draft = { id: 'draft', filePath: null, content: 'text' }
  const stored = access.restrictSession({
    activeId: 'draft',
    documents: [draft, { filePath: '/a.md' }, { filePath: '/etc/hosts' }],
    recentFiles: [{ filePath: '/etc/hosts' }],
  })
  assert.deepEqual(stored, { activeId: 'draft', documents: [draft, { filePath: '/a.md' }], recentFiles: [] })
})
