import { useEffect } from 'react'
import { BrandPage } from './components/BrandPage.jsx'
import { DocumentView } from './components/DocumentView.jsx'
import { LibraryPanel } from './components/LibraryPanel.jsx'
import { Rail } from './components/Rail.jsx'
import { TabStrip } from './components/TabStrip.jsx'
import { Toast } from './components/Toast.jsx'
import { Toolbar } from './components/Toolbar.jsx'
import { useFindBar } from './hooks/useFindBar.js'
import { useTheme } from './hooks/useTheme.js'
import { useWorkspace } from './hooks/useWorkspace.js'
import { displayName, isDirty } from './workspace/documents.js'

export function App({ bridge, workspace }) {
  const { documents, activeId, recentFiles, libraryOpen, outlineOpen, ready, toast } = useWorkspace(workspace)
  const [theme, toggleTheme] = useTheme()
  const find = useFindBar()
  const active = documents.find((document) => document.id === activeId)

  const { show: showFind, move: moveFind } = find
  useEffect(() => {
    const commands = {
      new: workspace.createDocument,
      open: workspace.chooseFiles,
      'reopen-recent': workspace.reopenRecent,
      close: () => workspace.close(),
      save: () => workspace.save(),
      'save-as': () => workspace.save(undefined, { as: true }),
      'save-all': workspace.saveAll,
      find: showFind,
      'find-next': () => moveFind(1),
      'find-previous': () => moveFind(-1),
      reader: () => workspace.setMode('reader'),
      editor: () => workspace.setMode('editor'),
      library: workspace.toggleLibrary,
      outline: workspace.toggleOutline,
      'next-tab': () => workspace.cycle(1),
      'previous-tab': () => workspace.cycle(-1),
    }
    return bridge.onMenuCommand((command) => commands[command]?.())
  }, [bridge, moveFind, showFind, workspace])

  useEffect(() => bridge.onOpenPath((filePath) => workspace.openPaths([filePath])), [bridge, workspace])

  // Runs after the two subscriptions above: the main process now sends the files
  // and commands that arrived while the session was being restored.
  useEffect(() => {
    if (ready) bridge.ready()
  }, [bridge, ready])

  const title = `${isDirty(active) ? '• ' : ''}${displayName(active.fileName)}`
  useEffect(() => {
    bridge.setTitle(title)
  }, [bridge, title])

  if (!ready) {
    return (
      <div className="boot-screen">
        <BrandPage />
        <p>Bringing back your documents…</p>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <Rail
        libraryOpen={libraryOpen}
        theme={theme}
        onAbout={bridge.showAbout}
        onOpen={workspace.chooseFiles}
        onToggleLibrary={workspace.toggleLibrary}
        onToggleTheme={toggleTheme}
      />
      {libraryOpen && (
        <LibraryPanel
          activeId={activeId}
          documents={documents}
          recentFiles={recentFiles}
          workspace={workspace}
          onReveal={bridge.revealFile}
        />
      )}
      <main className="workspace">
        <Toolbar document={active} outlineOpen={outlineOpen} workspace={workspace} />
        {documents.length > 1 && <TabStrip activeId={activeId} documents={documents} workspace={workspace} />}
        <DocumentView
          document={active}
          documents={documents}
          find={find}
          isDark={theme === 'dark'}
          outlineOpen={outlineOpen}
          workspace={workspace}
          onOpenExternal={bridge.openExternal}
        />
      </main>
      {toast && <Toast key={toast.id} toast={toast} onDismiss={workspace.dismissToast} />}
    </div>
  )
}
