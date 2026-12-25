import { markdownLanguage } from '@codemirror/lang-markdown'
import { NodeType, Tree } from '@lezer/common'

/**
 * Lets the Markdown parser give up on a document instead of throwing. Thousands
 * of nested brackets overflow its call stack, and an exception here would take
 * the editor down with it. Such a document is shown without colours and without an outline.
 *
 * @type {{ wrap: import('@lezer/common').ParseWrapper }}
 */
export const parseOrGiveUp = {
  wrap: (inner, input) => ({
    advance() {
      try {
        return inner.advance()
      } catch {
        return new Tree(NodeType.none, [], [], input.length)
      }
    },
    get parsedPos() {
      return inner.parsedPos
    },
    get stoppedAt() {
      return inner.stoppedAt
    },
    stopAt: (position) => inner.stopAt(position),
  }),
}

/** @type {any} The published type leaves out that Markdown parsers can be configured. */
const parser = markdownLanguage.parser

/** @type {import('@lezer/common').Parser} */
export const markdownParser = parser.configure(parseOrGiveUp)
