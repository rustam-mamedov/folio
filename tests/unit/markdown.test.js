import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { createEditorState } from '../../src/editor/createEditorState.js'
import { buildOutline } from '../../src/lib/outline.js'
import { headingAnchors, slugify } from '../../src/reader/headingAnchors.js'
import { highlightCode } from '../../src/reader/highlightCode.js'
import { resolveUrl } from '../../src/reader/urls.js'

test('the outline lists headings and nothing else', () => {
  const text = [
    '# Title with `code`, *emphasis* and [a link](https://example.com)',
    '',
    '```sh',
    '# a comment, not a heading',
    '```',
    '',
    'Underlined title',
    '----------------',
    '',
    '### Closed heading ###',
    '##### Too deep',
    '#',
    '> ## In a quote',
  ].join('\n')
  assert.deepEqual(buildOutline(text), [
    { level: 1, title: 'Title with code, emphasis and a link', line: 1 },
    { level: 2, title: 'Underlined title', line: 7 },
    { level: 3, title: 'Closed heading', line: 10 },
    { level: 2, title: 'In a quote', line: 13 },
  ])
})

function render(text) {
  const options = { remarkPlugins: [remarkGfm], rehypePlugins: [headingAnchors] }
  return renderToStaticMarkup(createElement(ReactMarkdown, options, text))
}

test('the outline and the reader agree on where headings are', () => {
  const text = '# One\n\ntext\n\nTwo\n===\n\n- item\n\n## Three\n\n## Three\n'
  const html = render(text)
  const headings = [...html.matchAll(/<h\d id="(.*?)" data-line="(\d+)">/g)]
  assert.deepEqual(
    headings.map(([, , line]) => Number(line)),
    buildOutline(text).map((heading) => heading.line),
  )
  assert.deepEqual(
    headings.map(([, id]) => id),
    ['one', 'two', 'three', 'three-1'],
  )
})

test('brackets nested too deeply for the parser cost the outline, not the document', () => {
  const text = '!['.repeat(50_000) + '](a)'.repeat(50_000)
  assert.deepEqual(buildOutline(text), [])
  assert.equal(createEditorState(text).doc.toString(), text)
})

test('every heading gets an id of its own', () => {
  const idsOf = (text) => [...render(text).matchAll(/<h\d[^>]* id="(.*?)"/g)].map(([, id]) => id)
  assert.deepEqual(idsOf('# a\n# a\n# a-1\n# a'), ['a', 'a-1', 'a-1-1', 'a-2'])
  assert.deepEqual(idsOf('# a-1\n# a\n# a'), ['a-1', 'a', 'a-2'])
})

test('footnotes keep the ids that connect them to the text', () => {
  const html = render('Text[^1]\n\n[^1]: Note')
  const ids = new Set([...html.matchAll(/ id="(.*?)"/g)].map(([, id]) => id))
  const references = [...html.matchAll(/(?:href="#|aria-describedby=")(.*?)"/g)].map(([, id]) => id)
  assert.equal(references.length, 3)
  for (const id of references) assert.ok(ids.has(id), id)
})

test('heading ids follow GitHub', () => {
  assert.equal(slugify('What is new in 2.0?'), 'what-is-new-in-20')
  assert.equal(slugify('Caf\u00e9 & bar'), 'caf\u00e9--bar')
  assert.equal(slugify('snake_case and-dash'), 'snake_case-and-dash')
})

test('code is escaped with and without highlighting', () => {
  const code = '<img src=x onerror=alert(1)> & "quotes"'
  for (const language of [undefined, 'no-such-language', 'js', 'html', 'markdown']) {
    assert.doesNotMatch(highlightCode(code, language), /<img/, String(language))
  }
  assert.equal(highlightCode('a < b && c', undefined), 'a &lt; b &amp;&amp; c')
  assert.match(highlightCode('const a = 1', 'js'), /hljs-keyword/)
})

test('active addresses are dropped from links and pictures', () => {
  for (const url of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'vbscript:x', 'data:text/html,<script>']) {
    assert.equal(resolveUrl(url, 'href', null), '', url)
    assert.equal(resolveUrl(url, 'src', '/notes/a.md'), '', url)
  }
  assert.equal(resolveUrl('data:image/png;base64,AA', 'href', null), '')
  assert.equal(resolveUrl('file:///etc/hosts', 'src', '/notes/a.md'), '')
})

test('relative pictures are requested through the main process', () => {
  const url = new URL(resolveUrl('img/a b.png', 'src', '/notes/a.md'))
  assert.equal(url.protocol, 'folio-image:')
  assert.equal(url.searchParams.get('document'), '/notes/a.md')
  assert.equal(url.searchParams.get('source'), 'img/a b.png')

  assert.equal(resolveUrl('img/a.png', 'src', null), 'img/a.png')
  assert.equal(resolveUrl('https://example.com/a.png', 'src', '/notes/a.md'), 'https://example.com/a.png')
  assert.equal(resolveUrl('data:image/png;base64,AA', 'src', '/notes/a.md'), 'data:image/png;base64,AA')
})
