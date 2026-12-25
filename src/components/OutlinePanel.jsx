import { useMemo } from 'react'
import { ChevronRight, Clock3, Code2, Hash, ListTree, Type, X } from 'lucide-react'
import { documentStats, plural } from '../lib/format.js'
import { buildOutline } from '../lib/outline.js'

export function OutlinePanel({ text, onClose, onSelectLine }) {
  const outline = useMemo(() => buildOutline(text), [text])
  const stats = useMemo(() => documentStats(text), [text])

  return (
    <aside className="outline-panel" aria-label="Outline">
      <div className="outline-header">
        <div>
          <ListTree size={14} />
          <span>Outline</span>
        </div>
        <button type="button" onClick={onClose} aria-label="Hide outline">
          <X size={14} />
        </button>
      </div>
      <nav className="outline-list" aria-label="Headings">
        {outline.map(({ level, title, line }) => (
          <button
            key={line}
            type="button"
            className={`outline-item level-${level}`}
            onClick={() => onSelectLine(line)}
            title={`Line ${line}`}
          >
            <ChevronRight size={12} />
            <span>{title}</span>
          </button>
        ))}
        {!outline.length && <p className="outline-empty">Headings in the document will appear here.</p>}
      </nav>
      <div className="document-stats">
        <div>
          <Type size={14} />
          <span>{plural(stats.words, 'word')}</span>
        </div>
        <div>
          <Clock3 size={14} />
          <span>{stats.minutes} min read</span>
        </div>
        <div>
          <Hash size={14} />
          <span>{plural(stats.lines, 'line')}</span>
        </div>
        <div>
          <Code2 size={14} />
          <span>{plural(stats.characters, 'character')}</span>
        </div>
      </div>
    </aside>
  )
}
