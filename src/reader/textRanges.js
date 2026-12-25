import { findMatches } from '../lib/search.js'

// Interface text inside the page that is not part of the document.
const NOT_CONTENT = '.document-end, .code-caption'

/**
 * Finds `query` in rendered text. A match may span several elements, for
 * example when half of a word is bold.
 *
 * @returns {Range[]}
 */
export function findRanges(root, query) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, (node) =>
    node.parentElement.closest(NOT_CONTENT) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  )
  const segments = []
  let text = ''
  while (walker.nextNode()) {
    segments.push({ node: walker.currentNode, start: text.length })
    text += walker.currentNode.nodeValue
  }

  // Matches come in document order, so one pass over the segments is enough.
  let current = 0
  const advanceTo = (offset) => {
    while (segments[current + 1]?.start <= offset) current += 1
    return segments[current]
  }

  return findMatches(text, query).map(({ start, end }) => {
    const range = document.createRange()
    const first = advanceTo(start)
    range.setStart(first.node, start - first.start)
    const last = advanceTo(end - 1)
    range.setEnd(last.node, end - last.start)
    return range
  })
}
