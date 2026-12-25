import { useMemo, useState } from 'react'
import { FilePlus2, FileText, FolderOpen, History, PanelLeftClose, Search, X } from 'lucide-react'
import { formatRecentTime, shortFolder } from '../lib/format.js'
import { displayName, isDirty } from '../workspace/documents.js'

export function LibraryPanel({ activeId, documents, recentFiles, workspace, onReveal }) {
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  const matches = (name, filePath) => `${name} ${filePath ?? ''}`.toLowerCase().includes(needle)

  const openPaths = useMemo(() => new Set(documents.map((document) => document.filePath)), [documents])
  const visibleDocuments = documents.filter((document) => matches(document.fileName, document.filePath))
  const visibleRecent = recentFiles.filter((file) => matches(file.name, file.filePath))

  return (
    <aside className="library-panel" aria-label="Library">
      <div className="library-titlebar">
        <h2>Library</h2>
        <button type="button" onClick={workspace.toggleLibrary} aria-label="Hide library">
          <PanelLeftClose size={16} />
        </button>
      </div>

      <div className="library-actions">
        <button type="button" onClick={workspace.createDocument}>
          <FilePlus2 size={15} />
          <span>New</span>
          <kbd>⌘N</kbd>
        </button>
        <button type="button" onClick={workspace.chooseFiles}>
          <FolderOpen size={15} />
          <span>Open</span>
        </button>
      </div>

      <div className="library-search">
        <Search size={13} />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter documents"
          aria-label="Filter documents"
          spellCheck="false"
        />
        {query && (
          <button type="button" onClick={() => setQuery('')} aria-label="Clear filter">
            <X size={12} />
          </button>
        )}
      </div>

      <section className="library-section open-section" aria-label="Open documents">
        <div className="section-label">
          <span>Open</span>
          <b>{documents.length}</b>
        </div>
        <div className="library-list">
          {visibleDocuments.map((document) => (
            <OpenDocumentRow
              key={document.id}
              document={document}
              isActive={document.id === activeId}
              onActivate={() => workspace.activate(document.id)}
              onClose={() => workspace.close(document.id)}
            />
          ))}
        </div>
      </section>

      <section className="library-section recent-section" aria-label="Recent documents">
        <div className="section-label">
          <span>
            <History size={12} />
            Recent
          </span>
          <small>⇧⌘T</small>
        </div>
        <div className="library-list">
          {visibleRecent.map((file) => (
            <RecentFileRow
              key={file.filePath}
              file={file}
              isOpen={openPaths.has(file.filePath)}
              onForget={() => workspace.forgetRecent(file.filePath)}
              onOpen={() => workspace.openPaths([file.filePath])}
              onReveal={() => onReveal(file.filePath)}
            />
          ))}
          {!visibleRecent.length && (
            <p className="library-empty">
              {needle ? 'Nothing matches the filter.' : 'Files you open will be listed here.'}
            </p>
          )}
        </div>
      </section>
    </aside>
  )
}

function OpenDocumentRow({ document, isActive, onActivate, onClose }) {
  const place = document.filePath
    ? shortFolder(document.filePath)
    : document.isWelcome
      ? 'Sample'
      : 'Not saved yet'
  return (
    <div className={`library-row ${isActive ? 'active' : ''}`}>
      <button
        type="button"
        className="library-file"
        onClick={onActivate}
        aria-current={isActive || undefined}
      >
        <span className="library-file-icon">
          <FileText size={14} />
          {isDirty(document) && <i />}
        </span>
        <span className="library-file-copy">
          <strong>{displayName(document.fileName)}</strong>
          <small>{place}</small>
        </span>
      </button>
      <button
        type="button"
        className="library-row-close"
        onClick={onClose}
        aria-label={`Close ${document.fileName}`}
      >
        <X size={13} />
      </button>
    </div>
  )
}

function RecentFileRow({ file, isOpen, onForget, onOpen, onReveal }) {
  return (
    <div className="library-row recent-row">
      <button type="button" className="library-file" onClick={onOpen}>
        <span className="library-file-icon recent">
          <FileText size={13} />
        </span>
        <span className="library-file-copy">
          <strong>{displayName(file.name)}</strong>
          <small>{isOpen ? 'Open now' : formatRecentTime(file.lastOpened)}</small>
        </span>
      </button>
      <div className="row-actions">
        <button
          type="button"
          className="row-action"
          onClick={onReveal}
          aria-label={`Show ${file.name} in Finder`}
          title="Show in Finder"
        >
          <FolderOpen size={12} />
        </button>
        <button
          type="button"
          className="row-action forget"
          onClick={onForget}
          aria-label={`Remove ${file.name} from recent files`}
          title="Remove from recent files"
        >
          <X size={13} />
        </button>
      </div>
    </div>
  )
}
