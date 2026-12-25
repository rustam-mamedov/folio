import { memo, useCallback } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { plural } from '../lib/format.js'
import { headingAnchors } from './headingAnchors.js'
import { highlightCode } from './highlightCode.js'
import { resolveUrl } from './urls.js'

// These must keep their identity between renders. New objects would make React
// rebuild the whole page, which used to happen on every scroll event.
const REMARK_PLUGINS = [remarkGfm]
const REHYPE_PLUGINS = [headingAnchors]
const COMPONENTS = { pre: CodeBlock, table: Table }

/**
 * A Markdown document as React elements. HTML inside the document is shown as
 * text: react-markdown only creates elements for Markdown syntax.
 */
export const MarkdownPage = memo(function MarkdownPage(
  /** @type {{ text: string, documentPath: string | null }} */ { text, documentPath },
) {
  const urlTransform = useCallback(
    (url, attribute) => resolveUrl(url, attribute, documentPath),
    [documentPath],
  )
  return (
    <ReactMarkdown
      components={COMPONENTS}
      rehypePlugins={REHYPE_PLUGINS}
      remarkPlugins={REMARK_PLUGINS}
      urlTransform={urlTransform}
    >
      {text}
    </ReactMarkdown>
  )
})

function CodeBlock({ children }) {
  const { children: source, className = '' } = children.props
  const code = String(source ?? '').replace(/\n$/, '')
  const language = /language-(\S+)/.exec(className)?.[1]
  return (
    <div className="code-block">
      <div className="code-caption">
        <span>{language ?? 'text'}</span>
        <span>{plural(code.split('\n').length, 'line')}</span>
      </div>
      <pre>
        <code dangerouslySetInnerHTML={{ __html: highlightCode(code, language?.toLowerCase()) }} />
      </pre>
    </div>
  )
}

function Table({ children }) {
  return (
    <div className="table-scroll">
      <table>{children}</table>
    </div>
  )
}
