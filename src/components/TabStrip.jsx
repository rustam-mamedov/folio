import { useEffect, useRef } from 'react'
import { FileText, Plus, X } from 'lucide-react'
import { displayName, isDirty } from '../workspace/documents.js'

export function TabStrip({ activeId, documents, workspace }) {
  const draggedId = useRef(null)
  const listRef = useRef(null)

  useEffect(() => {
    listRef.current.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeId])

  const onKeyDown = (event) => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!direction || !event.target.matches('[role=tab]')) return
    event.preventDefault()
    workspace.cycle(direction)
    requestAnimationFrame(() => listRef.current?.querySelector('[aria-selected=true]')?.focus())
  }

  return (
    <div className="tab-strip">
      <div
        className="tab-scroll"
        role="tablist"
        aria-label="Open documents"
        ref={listRef}
        onKeyDown={onKeyDown}
      >
        {documents.map((document) => {
          const isActive = document.id === activeId
          return (
            <div
              key={document.id}
              role="presentation"
              className={`document-tab ${isActive ? 'active' : ''}`}
              title={document.filePath ?? document.fileName}
              draggable
              onDragStart={() => {
                draggedId.current = document.id
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => workspace.move(draggedId.current, document.id)}
              onAuxClick={(event) => {
                if (event.button === 1) workspace.close(document.id)
              }}
            >
              <button
                type="button"
                role="tab"
                className="tab-label"
                aria-selected={isActive}
                tabIndex={isActive ? 0 : -1}
                onClick={() => workspace.activate(document.id)}
              >
                <FileText size={12} />
                <span>{displayName(document.fileName)}</span>
              </button>
              <button
                type="button"
                className={`tab-close ${isDirty(document) ? 'dirty' : ''}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => workspace.close(document.id)}
                aria-label={`Close ${document.fileName}`}
              >
                <i className="tab-dirty" />
                <X size={12} />
              </button>
            </div>
          )
        })}
      </div>
      <button
        type="button"
        className="tab-add"
        onClick={workspace.createDocument}
        aria-label="New document"
        title="New document (⌘N)"
      >
        <Plus size={15} />
      </button>
    </div>
  )
}
