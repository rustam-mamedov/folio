import { Files, FolderOpen, Info, Moon, Sun } from 'lucide-react'
import { BrandPage } from './BrandPage.jsx'
import { IconButton } from './IconButton.jsx'

export function Rail({ libraryOpen, theme, onAbout, onOpen, onToggleLibrary, onToggleTheme }) {
  return (
    <aside className="rail">
      <BrandPage />
      <div className="rail-actions">
        <IconButton
          label="Library"
          shortcut="⇧⌘L"
          active={libraryOpen}
          aria-pressed={libraryOpen}
          onClick={onToggleLibrary}
        >
          <Files size={19} strokeWidth={1.8} />
        </IconButton>
        <IconButton label="Open files" shortcut="⌘O" onClick={onOpen}>
          <FolderOpen size={19} strokeWidth={1.8} />
        </IconButton>
      </div>
      <div className="rail-bottom">
        <IconButton label={theme === 'dark' ? 'Light theme' : 'Dark theme'} onClick={onToggleTheme}>
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </IconButton>
        <IconButton label="About Folio" onClick={onAbout}>
          <Info size={18} />
        </IconButton>
      </div>
    </aside>
  )
}
