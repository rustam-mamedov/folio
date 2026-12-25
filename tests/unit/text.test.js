import assert from 'node:assert/strict'
import { test } from 'node:test'
import { documentStats, formatRecentTime, plural, shortFolder } from '../../src/lib/format.js'
import { findMatches } from '../../src/lib/search.js'

const found = (text, query) => findMatches(text, query).map(({ start, end }) => text.slice(start, end))

test('search ignores case and finds every match once', () => {
  assert.deepEqual(found('Folio, folio, FOLIO', 'folio'), ['Folio', 'folio', 'FOLIO'])
  assert.deepEqual(findMatches('aaaa', 'aa'), [
    { start: 0, end: 2 },
    { start: 2, end: 4 },
  ])
  assert.deepEqual(findMatches('text', ''), [])
  assert.deepEqual(found('a.b a+b', 'a.b'), ['a.b'])
})

test('search works outside Latin and next to letters that change length', () => {
  assert.deepEqual(found('Привет, ПРИВЕТ', 'привет'), ['Привет', 'ПРИВЕТ'])
  // Lowercase "İ" is two characters long; offsets after it must not shift.
  assert.deepEqual(found('İstanbul and Izmir, 👋 Izmir', 'izmir'), ['Izmir', 'Izmir'])
})

test('recent times are calendar days', () => {
  const now = new Date(2026, 4, 12, 0, 10)
  assert.equal(formatRecentTime(new Date(2026, 4, 12, 0, 5), now), 'Today, 00:05')
  assert.equal(formatRecentTime(new Date(2026, 4, 11, 23, 50), now), 'Yesterday')
  assert.equal(formatRecentTime(new Date(2026, 3, 30, 9), now), 'Apr 30')
})

test('folders are shortened to the last two', () => {
  assert.equal(shortFolder('/note.md'), '/')
  assert.equal(shortFolder('/tmp/note.md'), '/tmp')
  assert.equal(shortFolder('/home/me/notes/work/note.md'), '…/notes/work')
})

test('document statistics', () => {
  assert.deepEqual(documentStats(''), { words: 0, characters: 0, lines: 1, minutes: 1 })
  assert.deepEqual(documentStats('two  words\n'), { words: 2, characters: 11, lines: 2, minutes: 1 })
  assert.equal(documentStats('word '.repeat(211)).minutes, 2)
  assert.equal(plural(1, 'line'), '1 line')
  assert.equal(plural(1200, 'line'), '1,200 lines')
})
