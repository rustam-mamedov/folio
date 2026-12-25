import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isDirty } from '../../src/workspace/documents.js'
import { createWorkspace } from '../../src/workspace/workspace.js'
import { createFakeBridge } from './fake-bridge.js'

async function start(options) {
  const bridge = createFakeBridge(options)
  const workspace = createWorkspace({ bridge, welcomeText: '# Welcome' })
  await workspace.restore()
  return {
    bridge,
    workspace,
    names: () => workspace.getState().documents.map((document) => document.fileName),
    active: () => {
      const { documents, activeId } = workspace.getState()
      return documents.find((document) => document.id === activeId)
    },
    toast: () => workspace.getState().toast,
    /** Quits and starts again with whatever was stored and is on the disk now. */
    relaunch: () => {
      workspace.storeNow()
      return start({ files: Object.fromEntries(bridge.disk), session: bridge.stored })
    },
  }
}

const twoFiles = { '/notes/a.md': 'A', '/notes/b.md': 'B' }

test('the first launch shows the welcome document until a file is opened', async () => {
  const { workspace, names, active } = await start({ files: twoFiles })
  assert.deepEqual(names(), ['Welcome to Folio.md'])
  await workspace.openPaths(['/notes/a.md', '/notes/b.md'])
  assert.deepEqual(names(), ['a.md', 'b.md'])
  assert.equal(active().fileName, 'b.md')
})

test('a file is opened in one tab only', async () => {
  const { workspace, names, active } = await start({ files: twoFiles })
  await Promise.all([
    workspace.openPaths(['/notes/a.md', '/notes/b.md']),
    workspace.openPaths(['/notes/a.md']),
  ])
  assert.deepEqual(names(), ['a.md', 'b.md'])
  assert.equal(active().fileName, 'a.md')
})

test('a missing file is reported and leaves the recent list', async () => {
  const session = { recentFiles: [{ filePath: '/gone.md', name: 'gone.md', lastOpened: '2026-01-01' }] }
  const { workspace, names, toast } = await start({ files: twoFiles, session })
  await workspace.openPaths(['/gone.md', '/notes/a.md'])
  assert.deepEqual(names(), ['a.md'])
  assert.deepEqual(
    workspace.getState().recentFiles.map((entry) => entry.name),
    ['a.md'],
  )
  await workspace.openPaths(['/gone.md'])
  assert.match(toast().message, /Could not open gone\.md: The file no longer exists/)
})

test('links open relative to the document', async () => {
  const { workspace, names, active, toast } = await start({ files: twoFiles })
  await workspace.openPaths(['/notes/a.md'])
  await workspace.openLink(active().id, 'b.md')
  assert.deepEqual(names(), ['a.md', 'b.md'])
  await workspace.openLink(active().id, 'setup.command')
  assert.equal(toast().kind, 'error')

  workspace.createDocument()
  await workspace.openLink(active().id, 'b.md')
  assert.match(toast().message, /Save this document first/)
})

test('new documents get different names', async () => {
  const { workspace, names } = await start()
  workspace.createDocument()
  workspace.createDocument()
  assert.deepEqual(names(), ['Untitled.md', 'Untitled 2.md'])
})

test('closing the active tab selects its neighbour, closing another keeps the selection', async () => {
  const { workspace, names, active } = await start({ files: { ...twoFiles, '/notes/c.md': 'C' } })
  await workspace.openPaths(['/notes/a.md', '/notes/b.md', '/notes/c.md'])
  const [a, b] = workspace.getState().documents
  await workspace.close(a.id)
  assert.equal(active().fileName, 'c.md')
  workspace.activate(b.id)
  await workspace.close()
  assert.equal(active().fileName, 'c.md')
  await workspace.close()
  assert.deepEqual(names(), ['Welcome to Folio.md'])
})

test('tabs can be cycled and reordered', async () => {
  const { workspace, names, active } = await start({ files: { ...twoFiles, '/notes/c.md': 'C' } })
  await workspace.openPaths(['/notes/a.md', '/notes/b.md', '/notes/c.md'])
  workspace.cycle(1)
  assert.equal(active().fileName, 'a.md')
  workspace.cycle(-1)
  assert.equal(active().fileName, 'c.md')
  const [a, , c] = workspace.getState().documents
  workspace.move(c.id, a.id)
  assert.deepEqual(names(), ['c.md', 'a.md', 'b.md'])
  workspace.move(c.id, 'no-such-tab')
  assert.deepEqual(names(), ['c.md', 'a.md', 'b.md'])
})

test('closing an edited document asks, and every answer is respected', async () => {
  const { bridge, workspace, names, active } = await start({ files: twoFiles })
  await workspace.openPaths(['/notes/a.md', '/notes/b.md'])
  workspace.edit(active().id, 'B edited')

  bridge.answers.confirmClose = ['cancel']
  await workspace.close()
  assert.deepEqual(names(), ['a.md', 'b.md'])

  bridge.answers.confirmClose = ['save']
  await workspace.close()
  assert.deepEqual(names(), ['a.md'])
  assert.equal(bridge.disk.get('/notes/b.md'), 'B edited')

  workspace.edit(active().id, 'A edited')
  bridge.answers.confirmClose = ['discard']
  await workspace.close()
  assert.equal(bridge.disk.get('/notes/a.md'), 'A')
})

test('a document stays open when saving it on close is cancelled', async () => {
  const { bridge, workspace, active } = await start()
  workspace.createDocument()
  workspace.edit(active().id, 'draft')
  bridge.answers = { confirmClose: ['save'], saveAs: [null], overwrite: [] }
  await workspace.close()
  assert.equal(active().content, 'draft')
})

test('an untitled document gets its file name from the save dialog', async () => {
  const { bridge, workspace, active } = await start()
  workspace.createDocument()
  workspace.edit(active().id, 'text')
  bridge.answers.saveAs = ['/notes/new.md']
  assert.equal(await workspace.save(), true)
  assert.equal(active().fileName, 'new.md')
  assert.equal(active().filePath, '/notes/new.md')
  assert.equal(isDirty(active()), false)
  assert.equal(workspace.getState().recentFiles[0].filePath, '/notes/new.md')
})

test('text typed during a save stays marked as unsaved', async () => {
  const { bridge, workspace, active } = await start({ files: twoFiles })
  await workspace.openPaths(['/notes/a.md'])
  const { id } = active()
  workspace.edit(id, 'A1')
  const saving = workspace.save()
  await Promise.resolve()
  workspace.edit(id, 'A12')
  await saving
  assert.equal(bridge.disk.get('/notes/a.md'), 'A1')
  assert.equal(active().content, 'A12')
  assert.equal(isDirty(active()), true)
})

test('text typed while a closing document is being saved keeps it open', async () => {
  const { bridge, workspace, active } = await start({ files: twoFiles })
  await workspace.openPaths(['/notes/a.md'])
  workspace.edit(active().id, 'first')
  const { saveFile } = bridge
  bridge.saveFile = async (request) => {
    workspace.edit(active().id, 'first and second')
    return saveFile(request)
  }
  bridge.answers.confirmClose = ['save']
  await workspace.close()
  assert.equal(bridge.disk.get('/notes/a.md'), 'first')
  assert.equal(active().content, 'first and second')
})

test('two quick saves do not look like a conflict', async () => {
  const { bridge, workspace, active } = await start({ files: twoFiles })
  await workspace.openPaths(['/notes/a.md'])
  workspace.edit(active().id, 'A1')
  const first = workspace.save()
  workspace.edit(active().id, 'A2')
  await Promise.all([first, workspace.save()])
  assert.deepEqual(bridge.asked, [])
  assert.equal(bridge.disk.get('/notes/a.md'), 'A2')
})

test('a save over a file changed elsewhere can be cancelled', async () => {
  const { bridge, workspace, active } = await start({ files: twoFiles })
  await workspace.openPaths(['/notes/a.md'])
  workspace.edit(active().id, 'mine')
  bridge.disk.set('/notes/a.md', 'theirs')

  assert.equal(await workspace.save(), false)
  assert.equal(bridge.disk.get('/notes/a.md'), 'theirs')
  assert.equal(isDirty(active()), true)

  bridge.answers.overwrite = [true]
  assert.equal(await workspace.save(), true)
  assert.equal(bridge.disk.get('/notes/a.md'), 'mine')
})

test('a file that could not be decoded is never overwritten', async () => {
  const { bridge, workspace, active, toast } = await start({ files: { '/old.txt': 'caf\ufffd' } })
  bridge.formats['/old.txt'] = { lossy: true }
  await workspace.openPaths(['/old.txt'])
  assert.match(toast().message, /not valid UTF-8/)
  workspace.edit(active().id, 'edited')
  bridge.answers.saveAs = ['/old.txt', '/new.txt']
  assert.equal(await workspace.save(), false)
  assert.match(toast().message, /Choose another name/)
  await workspace.save()
  assert.equal(bridge.asked[0], 'save as old (UTF-8).txt')
  assert.equal(bridge.disk.get('/old.txt'), 'caf\ufffd')
  assert.equal(bridge.disk.get('/new.txt'), 'edited')
})

test('"Save As" over a file open in another tab leaves one tab per file', async () => {
  const { bridge, workspace, names } = await start({ files: twoFiles })
  await workspace.openPaths(['/notes/a.md', '/notes/b.md'])
  bridge.answers.saveAs = ['/notes/a.md']
  await workspace.save(undefined, { as: true })
  assert.deepEqual(names(), ['a.md'])
  assert.equal(bridge.disk.get('/notes/a.md'), 'B')
})

test('"Save As" over a file with unsaved edits in another tab keeps those edits as a draft', async () => {
  const { bridge, workspace } = await start({ files: twoFiles })
  await workspace.openPaths(['/notes/a.md', '/notes/b.md'])
  const [a] = workspace.getState().documents
  workspace.edit(a.id, 'A edited')
  bridge.answers.saveAs = ['/notes/a.md']
  await workspace.save(undefined, { as: true })
  const [draft, saved] = workspace.getState().documents
  assert.deepEqual([draft.content, draft.filePath], ['A edited', null])
  assert.deepEqual([saved.content, saved.filePath], ['B', '/notes/a.md'])
})

test('"Save All" writes every edited document and stops when the user cancels', async () => {
  const { bridge, workspace } = await start({ files: twoFiles })
  await workspace.openPaths(['/notes/a.md', '/notes/b.md'])
  workspace.createDocument()
  const [a, b, untitled] = workspace.getState().documents
  workspace.edit(a.id, 'A2')
  workspace.edit(b.id, 'B2')
  workspace.edit(untitled.id, 'new')
  bridge.answers.saveAs = [null, '/notes/c.md']

  await workspace.saveAll()
  assert.deepEqual([...bridge.disk.values()], ['A2', 'B2'])
  await workspace.saveAll()
  assert.equal(bridge.disk.get('/notes/c.md'), 'new')
  assert.equal(workspace.getState().documents.some(isDirty), false)
})

test('a file changed elsewhere is reloaded, unless there are unsaved edits', async () => {
  const { bridge, workspace, active } = await start({ files: twoFiles })
  await workspace.openPaths(['/notes/a.md'])
  bridge.disk.set('/notes/a.md', 'from git')
  await workspace.refresh()
  assert.equal(active().content, 'from git')
  assert.equal(isDirty(active()), false)

  workspace.edit(active().id, 'mine')
  bridge.disk.set('/notes/a.md', 'from git again')
  await workspace.refresh()
  assert.equal(active().content, 'mine')

  bridge.disk.delete('/notes/a.md')
  await workspace.refresh()
  assert.equal(active().content, 'mine')
})

test('recent files: newest first, limited, removable with undo', async () => {
  const files = Object.fromEntries(Array.from({ length: 16 }, (_, index) => [`/${index}.md`, 'x']))
  const { workspace } = await start({ files })
  await workspace.openPaths(Object.keys(files))
  const recent = () => workspace.getState().recentFiles.map((entry) => entry.filePath)
  assert.equal(recent().length, 14)
  assert.equal(recent()[0], '/15.md')

  workspace.forgetRecent('/14.md')
  assert.equal(recent()[1], '/13.md')
  assert.equal(workspace.getState().documents.length, 16)
  workspace.getState().toast.action.run()
  assert.equal(recent()[1], '/14.md')
})

test('a relaunch brings back tabs, drafts, order and selection', async () => {
  const { workspace, relaunch } = await start({ files: twoFiles })
  await workspace.openPaths(['/notes/a.md', '/notes/b.md'])
  workspace.createDocument()
  const [a, b, untitled] = workspace.getState().documents
  workspace.edit(b.id, 'B draft')
  workspace.edit(untitled.id, 'new draft')
  workspace.setMode('editor', a.id)
  workspace.activate(b.id)
  workspace.toggleOutline()

  const next = await relaunch()
  const documents = next.workspace.getState().documents
  assert.deepEqual(next.names(), ['a.md', 'b.md', 'Untitled.md'])
  assert.deepEqual(
    documents.map((document) => document.content),
    ['A', 'B draft', 'new draft'],
  )
  assert.deepEqual(documents.map(isDirty), [false, true, true])
  assert.equal(documents[0].mode, 'editor')
  assert.equal(next.active().fileName, 'b.md')
  assert.equal(next.workspace.getState().outlineOpen, false)

  assert.equal(await next.workspace.save(b.id), true)
  assert.deepEqual(next.bridge.asked, [], 'the file did not change, so nothing to ask')
})

test('a draft survives when its file is changed or deleted between launches', async () => {
  const { bridge, workspace, relaunch } = await start({ files: twoFiles })
  await workspace.openPaths(['/notes/a.md', '/notes/b.md'])
  for (const document of workspace.getState().documents) workspace.edit(document.id, 'draft')
  bridge.disk.set('/notes/a.md', 'changed')
  bridge.disk.delete('/notes/b.md')

  const next = await relaunch()
  const [a, b] = next.workspace.getState().documents
  assert.deepEqual([a.content, b.content], ['draft', 'draft'])
  assert.equal(await next.workspace.save(a.id), false)
  assert.deepEqual(next.bridge.asked, ['overwrite a.md'])
  assert.equal(await next.workspace.save(b.id), true)
  assert.equal(next.bridge.disk.get('/notes/b.md'), 'draft')
})

test('a saved file that disappeared between launches is reported', async () => {
  const { bridge, workspace, relaunch } = await start({ files: twoFiles })
  await workspace.openPaths(['/notes/a.md', '/notes/b.md'])
  bridge.disk.delete('/notes/b.md')
  const next = await relaunch()
  assert.deepEqual(next.names(), ['a.md'])
  assert.match(next.toast().message, /Could not reopen b\.md/)
})

test('edits in the welcome document become a draft', async () => {
  const { workspace, relaunch } = await start()
  workspace.edit('welcome', 'my notes')
  const next = await relaunch()
  assert.equal(next.active().content, 'my notes')
  assert.equal(isDirty(next.active()), true)
})

test('sessions written by Folio 0.5 are understood', async () => {
  const session = {
    documents: [
      {
        id: 'file-1',
        filePath: '/notes/a.md',
        fileName: 'a.md',
        content: 'one\r\ntwo\r\n',
        savedContent: 'one\r\ntwo\r\n',
        mode: 'reader',
        isWelcome: false,
        modifiedAt: 1760000000000,
      },
      {
        id: 'file-2',
        filePath: '/notes/b.md',
        fileName: 'b.md',
        // The old editor normalised line endings as soon as something was typed.
        content: 'B\nedited',
        savedContent: 'B\r\n',
        mode: 'editor',
        isWelcome: false,
        modifiedAt: 1760000000000,
      },
      {
        id: 'untitled-1',
        filePath: null,
        fileName: 'Untitled.md',
        content: 'draft',
        savedContent: '',
        mode: 'editor',
        isWelcome: false,
        modifiedAt: null,
      },
    ],
    activeId: 'untitled-1',
    recentFiles: [{ filePath: '/notes/a.md', name: 'a.md', lastOpened: '2026-01-01T00:00:00.000Z' }],
  }
  const files = { '/notes/a.md': 'one\ntwo\nthree\n', '/notes/b.md': 'B\n' }
  const { workspace, active, names } = await start({ files, session })
  const [a, b] = workspace.getState().documents
  assert.deepEqual(names(), ['a.md', 'b.md', 'Untitled.md'])
  assert.equal(a.content, 'one\ntwo\nthree\n', 'a clean tab shows the current file')
  assert.equal(isDirty(a), false)
  assert.equal(b.content, 'B\nedited')
  assert.equal(b.revision, 'rev:B\n')
  assert.equal(active().content, 'draft')
  assert.equal(workspace.getState().recentFiles.length, 1)
})

test('a session that cannot be read is set aside and does not stop the app', async () => {
  const bridge = createFakeBridge({ session: 'unreadable' })
  bridge.loadSession = async () => {
    throw new Error('You do not have permission to use this file')
  }
  const workspace = createWorkspace({ bridge, welcomeText: '' })
  await workspace.restore()
  assert.equal(workspace.getState().ready, true)
  assert.match(workspace.getState().toast.message, /kept as session\.damaged-1\.json/)
  workspace.storeNow()
  assert.equal(bridge.setAside, 'unreadable')
})

test('a damaged entry costs neither the other drafts nor its own text', async () => {
  const session = {
    documents: [
      { id: 'good', fileName: 'good.md', content: 'a draft', savedContent: '' },
      { id: 'bad', fileName: 'bad.md', content: 42 },
      null,
    ],
  }
  const { bridge, names, active, toast, relaunch } = await start({ session })
  assert.deepEqual(names(), ['good.md'])
  assert.equal(active().content, 'a draft')
  assert.match(toast().message, /could not be restored/)
  assert.deepEqual(bridge.setAside, session)
  assert.deepEqual((await relaunch()).names(), ['good.md'])
})

test('nothing is stored before the previous session has been restored', () => {
  const bridge = createFakeBridge({ session: { documents: [{ id: 'draft', content: 'precious' }] } })
  const workspace = createWorkspace({ bridge, welcomeText: '' })
  assert.equal(workspace.storeNow(), true)
  assert.equal(bridge.stored.documents[0].content, 'precious')
})

test('drafts are stored while the user keeps typing', async (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const { bridge, workspace, active, toast } = await start()
  workspace.createDocument()
  for (const text of ['d', 'dr', 'dra', 'draf']) {
    workspace.edit(active().id, text)
    context.mock.timers.tick(250)
  }
  assert.equal(bridge.stored.documents[0].content, 'draf')

  bridge.saveSession = async () => {
    throw new Error('The disk is full')
  }
  workspace.edit(active().id, 'draft')
  context.mock.timers.tick(1000)
  await new Promise(setImmediate)
  assert.match(toast().message, /Drafts are not being stored: The disk is full/)
})
