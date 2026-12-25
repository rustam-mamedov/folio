import { useCallback, useEffect, useRef } from 'react'
import { useSettledText } from '../hooks/useSettledText.js'
import { FindBar } from './FindBar.jsx'
import { OutlinePanel } from './OutlinePanel.jsx'
import { ReaderBoundary } from './ReaderBoundary.jsx'
import { ReaderPane } from './ReaderPane.jsx'
import { SourceEditor } from './SourceEditor.jsx'

export function DocumentView({ document, documents, find, isDark, outlineOpen, workspace, onOpenExternal }) {
  /** @type {import('react').MutableRefObject<{ revealLine(line: number): void }>} The visible pane. */
  const paneRef = useRef(null)
  // Reading positions and editor states (with their undo history) outlive the
  // panes, which are created anew for every document.
  const positions = useRef(new Map())
  const editorStates = useRef(new Map())

  useEffect(() => {
    const openIds = new Set(documents.map(({ id }) => id))
    for (const kept of [positions.current, editorStates.current]) {
      for (const id of kept.keys()) if (!openIds.has(id)) kept.delete(id)
    }
  }, [documents])

  const { id } = document
  const onChange = useCallback((text) => workspace.edit(id, text), [id, workspace])
  const onOpenDocument = useCallback((href) => workspace.openLink(id, href), [id, workspace])
  const outlineText = useSettledText(document)

  return (
    <div className={`document-area ${outlineOpen ? 'with-outline' : ''}`}>
      <div className="content-stage">
        {find.open && <FindBar find={find} />}
        {document.mode === 'reader' ? (
          <ReaderBoundary key={id} onError={() => workspace.fallBackToSource(id)}>
            <ReaderPane
              ref={paneRef}
              document={document}
              positions={positions.current}
              search={find.search}
              onOpenDocument={onOpenDocument}
              onOpenExternal={onOpenExternal}
            />
          </ReaderBoundary>
        ) : (
          <SourceEditor
            key={id}
            ref={paneRef}
            documentId={id}
            isDark={isDark}
            search={find.search}
            states={editorStates.current}
            text={document.content}
            onChange={onChange}
          />
        )}
      </div>
      {outlineOpen && (
        <OutlinePanel
          text={outlineText}
          onClose={workspace.toggleOutline}
          onSelectLine={(line) => paneRef.current.revealLine(line)}
        />
      )}
    </div>
  )
}
