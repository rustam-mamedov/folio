import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isExternalUrl, resolveDocumentLink } from '../../electron/links.cjs'

test('only web and mail links leave the app', () => {
  for (const url of ['https://example.com', 'http://localhost:3000', 'mailto:someone@example.com']) {
    assert.ok(isExternalUrl(url), url)
  }
  for (const url of [
    'file:///Applications/Calculator.app',
    'javascript:alert(1)',
    'smb://server/share',
    'x-apple.systempreferences:',
    '/etc/hosts',
    '',
    null,
  ]) {
    assert.ok(!isExternalUrl(url), String(url))
  }
})

test('links between documents are resolved from the folder of the document', () => {
  const resolve = (href) => resolveDocumentLink('/notes/work/index.md', href)
  assert.equal(resolve('plan.md'), '/notes/work/plan.md')
  assert.equal(resolve('../README.MD#install'), '/notes/README.MD')
  assert.equal(resolve('My%20plan.md?raw'), '/notes/work/My plan.md')
})

test('other relative links are not documents', () => {
  const resolve = (href) => resolveDocumentLink('/notes/index.md', href)
  for (const href of [
    'run.command',
    'archive.zip',
    'folder/',
    '#heading',
    '',
    '//server/share/a.md',
    'file:///a.md',
    'https://example.com/a.md',
    '%E0%A4%A.md',
    undefined,
  ]) {
    assert.equal(resolve(href), null, String(href))
  }
})
