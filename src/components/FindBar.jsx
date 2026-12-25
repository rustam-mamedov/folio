import { ChevronDown, ChevronUp, Search, X } from 'lucide-react'
import { formatNumber } from '../lib/format.js'

export function FindBar({ find }) {
  const { query, index, count, inputRef, hide, move, setQuery } = find
  const nothingFound = query !== '' && count === 0

  const onKeyDown = (event) => {
    if (event.key === 'Enter') move(event.shiftKey ? -1 : 1)
    else if (event.key === 'Escape') hide()
    else return
    event.preventDefault()
  }

  return (
    <div className={`find-bar ${nothingFound ? 'no-results' : ''}`} role="search" onKeyDown={onKeyDown}>
      <div className="find-field">
        <Search size={14} strokeWidth={1.8} aria-hidden="true" />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find in document"
          aria-label="Find in document"
          autoComplete="off"
          spellCheck="false"
        />
      </div>
      <span className="find-count" aria-live="polite">
        {nothingFound && 'No matches'}
        {count > 0 && `${formatNumber(index + 1)} of ${formatNumber(count)}`}
      </span>
      <div className="find-actions">
        <button
          type="button"
          onClick={() => move(-1)}
          disabled={!count}
          aria-label="Previous match"
          title="Previous match (⇧↩)"
        >
          <ChevronUp size={14} />
        </button>
        <button
          type="button"
          onClick={() => move(1)}
          disabled={!count}
          aria-label="Next match"
          title="Next match (↩)"
        >
          <ChevronDown size={14} />
        </button>
        <span className="find-divider" />
        <button type="button" onClick={hide} aria-label="Close find bar" title="Close (Esc)">
          <X size={14} />
        </button>
      </div>
    </div>
  )
}
