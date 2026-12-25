import { markdownLanguage } from '@codemirror/lang-markdown'

const HEADING = /^(?:ATX|Setext)Heading([1-4])$/
// Parts of a heading that are syntax rather than words.
const SYNTAX = new Set([
  'HeaderMark',
  'EmphasisMark',
  'StrikethroughMark',
  'CodeMark',
  'LinkMark',
  'LinkTitle',
  'LinkLabel',
  'HTMLTag',
])

/**
 * Headings of a document with their 1-based line numbers.
 *
 * Uses the editor's Markdown parser instead of a regular expression, so a
 * `# comment` in a code block is not a heading and an underlined title is.
 *
 * @param {string} text
 * @returns {{ level: number, title: string, line: number }[]}
 */
export function buildOutline(text) {
  const outline = []
  let line = 1
  let counted = 0

  markdownLanguage.parser.parse(text).iterate({
    enter(node) {
      const level = HEADING.exec(node.name)?.[1]
      if (!level) return
      for (; counted < node.from; counted += 1) if (text[counted] === '\n') line += 1
      const title = headingText(text, node.node)
      if (title) outline.push({ level: Number(level), title, line })
    },
  })
  return outline
}

function headingText(text, heading) {
  let title = ''
  let from = heading.from
  heading.cursor().iterate((node) => {
    if (node.from >= heading.to) return false
    // The address of a link is hidden, but a bare address is the visible text.
    const isHidden = SYNTAX.has(node.name) || (node.name === 'URL' && node.node.parent?.name !== heading.name)
    if (!isHidden) return true
    title += text.slice(from, node.from)
    from = node.to
    return false
  })
  return (title + text.slice(from, heading.to)).replace(/\s+/g, ' ').trim()
}
