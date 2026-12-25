import hljs from 'highlight.js'

/**
 * Highlighted HTML for a code block. Code without a known language is only
 * escaped: guessing colours for diagrams and logs makes them harder to read.
 */
export function highlightCode(code, language) {
  if (language && hljs.getLanguage(language)) {
    try {
      return hljs.highlight(code, { language, ignoreIllegals: true }).value
    } catch {
      // A broken grammar must not take the document down with it.
    }
  }
  return code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
