import { BookOpen, Check, FileText, PanelRightClose, PanelRightOpen, PencilLine, Save } from 'lucide-react'
import { shortFolder } from '../lib/format.js'
import { displayName, isDirty } from '../workspace/documents.js'
import { IconButton } from './IconButton.jsx'

export function Toolbar({ document, outlineOpen, workspace }) {
  const { fileName, filePath, isWelcome, mode } = document
  const dirty = isDirty(document)
  const needsSaving = dirty || (!filePath && !isWelcome)

  return (
    <header className="topbar">
      <div className="document-identity" title={filePath ?? fileName}>
        <span className="file-glyph">
          <FileText size={13} strokeWidth={1.9} />
        </span>
        <h1>{displayName(fileName)}</h1>
        {dirty && <span className="dirty-dot" role="img" aria-label="Unsaved changes" />}
        <span className="file-path">
          {filePath ? shortFolder(filePath) : isWelcome ? 'Sample document' : 'Not saved yet'}
        </span>
      </div>
      <div className="topbar-actions">
        <div className="mode-switch" role="group" aria-label="View">
          <ModeButton mode="reader" current={mode} onSelect={workspace.setMode}>
            <BookOpen size={14} /> <span>Reader</span>
          </ModeButton>
          <ModeButton mode="editor" current={mode} onSelect={workspace.setMode}>
            <PencilLine size={14} /> <span>Source</span>
          </ModeButton>
        </div>
        <button
          type="button"
          className={`save-button ${needsSaving ? 'attention' : ''}`}
          onClick={() => workspace.save()}
          disabled={!needsSaving}
        >
          {needsSaving ? <Save size={15} /> : <Check size={15} />}
          <span>{needsSaving ? 'Save' : 'Saved'}</span>
          {needsSaving && <kbd>⌘S</kbd>}
        </button>
        <span className="topbar-divider" aria-hidden="true" />
        <IconButton
          className="top-icon"
          label={outlineOpen ? 'Hide outline' : 'Show outline'}
          shortcut="⇧⌘O"
          onClick={workspace.toggleOutline}
        >
          {outlineOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
        </IconButton>
      </div>
    </header>
  )
}

function ModeButton({ mode, current, onSelect, children }) {
  const selected = mode === current
  return (
    <button
      type="button"
      className={selected ? 'selected' : ''}
      aria-pressed={selected}
      onClick={() => onSelect(mode)}
    >
      {children}
    </button>
  )
}
