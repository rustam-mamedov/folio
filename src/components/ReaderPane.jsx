import { forwardRef, useImperativeHandle, useRef } from 'react'
import { ArrowUp } from 'lucide-react'
import { useReaderFind } from '../hooks/useReaderFind.js'
import { useReadingPosition } from '../hooks/useReadingPosition.js'
import { MarkdownPage } from '../reader/MarkdownPage.jsx'

const EXTERNAL = /^(?:https?|mailto):/i

/**
 * @typedef {object} ReaderProps
 * @property {import('../workspace/documents.js').FolioDocument} document
 * @property {Map<string, number>} positions How far each document was read.
 * @property {import('../hooks/useFindBar.js').Search} search
 * @property {(href: string) => void} onOpenDocument
 * @property {(url: string) => void} onOpenExternal
 */

export const ReaderPane = forwardRef(function ReaderPane(
  /** @type {ReaderProps} */ { document, positions, search, onOpenDocument, onOpenExternal },
  ref,
) {
  const paneRef = useRef(null)
  const { progress, isFarFromTop, onScroll } = useReadingPosition(paneRef, document.id, positions)
  useReaderFind(paneRef, document.content, search)

  const scrollTo = (selector) => paneRef.current.querySelector(selector)?.scrollIntoView({ block: 'start' })

  useImperativeHandle(ref, () => ({
    revealLine: (line) => scrollTo(`[data-line="${line}"]`),
  }))

  // One handler for every link in the document. The page itself never navigates.
  const onClick = (event) => {
    const href = event.target.closest('a')?.getAttribute('href')
    if (href == null) return
    event.preventDefault()
    if (href.startsWith('#')) scrollTo(`[id="${CSS.escape(decodeAnchor(href))}"]`)
    else if (EXTERNAL.test(href)) onOpenExternal(href)
    else if (href) onOpenDocument(href)
  }

  return (
    <>
      <div className="reading-progress" style={{ transform: `scaleX(${progress})` }} />
      <section className="content-pane reader" ref={paneRef} onClick={onClick} onScroll={onScroll}>
        <article className="markdown-body">
          <MarkdownPage text={document.content} documentPath={document.filePath} />
          <div className="document-end">
            <span>End of document</span>
          </div>
        </article>
      </section>
      <button
        type="button"
        className={`back-to-top ${isFarFromTop ? 'visible' : ''}`}
        onClick={() => paneRef.current.scrollTo({ top: 0 })}
        aria-label="Back to top"
        title="Back to top"
        tabIndex={isFarFromTop ? 0 : -1}
      >
        <ArrowUp size={16} strokeWidth={1.8} />
      </button>
    </>
  )
})

function decodeAnchor(href) {
  try {
    return decodeURIComponent(href.slice(1))
  } catch {
    return href.slice(1)
  }
}
