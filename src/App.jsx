import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { EditorView, placeholder } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import hljs from 'highlight.js'
import {
  ArrowUp, BookOpen, Check, ChevronDown, ChevronRight, ChevronUp, CircleHelp, Clock3, Code2,
  FilePlus2, FileText, Files, FolderOpen, Hash, History,
  Info, ListTree, Moon, PanelLeftClose, PanelRightClose, PanelRightOpen,
  PencilLine, Plus, Save, Search, Sun, Type, Undo2, X,
} from 'lucide-react'

// Startup ordering (session restore vs. an `open-file` from Finder) is only
// legible with both sides timestamped in the shared main-process log.
const trace = (message, data) => window.folio?.log?.(message, data)

const WELCOME = `# Добро пожаловать в Folio

> Спокойное место для документов, идей и отчётов — без визуального шума.

Folio превращает обычный Markdown-файл в аккуратно свёрстанный документ. Откройте один или несколько файлов через **⌘O**, переключайтесь между ними во вкладках и продолжайте с того же места после перезапуска.

## Всё нужное — рядом

- Красивый режим чтения с поддержкой таблиц, списков и блоков кода
- Чистый редактор исходного Markdown с подсветкой синтаксиса
- Полка открытых и недавних файлов
- Автоматическое восстановление рабочей сессии

## Отчёты выглядят как отчёты

| Возможность | Статус | Комментарий |
| :-- | :--: | :-- |
| GitHub Flavored Markdown | ✓ | Таблицы, задачи, зачёркивание |
| Несколько документов | ✓ | Вкладки и быстрые переходы |
| Локальные файлы | ✓ | Данные остаются на вашем Mac |

### Пример кода

\`\`\`javascript
const report = await agent.run({
  format: 'markdown',
  tone: 'clear',
})
\`\`\`

---

Откройте первый документ кнопкой слева — и пусть чтение снова станет приятным.
`

function createSourceTheme(isDark) {
  return EditorView.theme({
  '&': { backgroundColor: 'var(--editor-bg)', color: 'var(--editor-ink)', height: '100%' },
  '.cm-content': {
    caretColor: 'var(--accent)',
    fontFamily: '"SFMono-Regular", "Cascadia Code", Menlo, monospace',
    fontSize: '14px',
    lineHeight: '25px',
    padding: '32px 0 120px',
  },
  '.cm-scroller': { overflow: 'auto', fontFamily: 'inherit' },
  '.cm-gutters': {
    backgroundColor: 'var(--editor-gutter)', color: 'var(--editor-gutter-ink)',
    borderRight: '1px solid var(--editor-divider)',
  },
  '.cm-gutterElement': { boxSizing: 'border-box', fontSize: '11px', lineHeight: '25px' },
  '.cm-lineNumbers .cm-gutterElement': { minWidth: '54px', padding: '0 15px 0 18px' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--line-active)' },
  '.cm-activeLineGutter': { color: 'var(--editor-gutter-active)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: 'var(--selection) !important' },
  '.cm-cursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '.cm-line': { padding: '0 28px' },
  '.cm-placeholder': { color: 'var(--editor-placeholder)', fontStyle: 'italic' },
  '.cm-matchingBracket': { color: 'var(--editor-ink)', backgroundColor: 'var(--accent-soft)', outline: '1px solid var(--accent)' },
  '.cm-foldPlaceholder': { background: 'var(--surface-2)', border: 'none', color: 'var(--muted)' },
  '&.cm-focused': { outline: 'none' },
  }, { dark: isDark })
}

const sourceHighlightStyle = HighlightStyle.define([
  { tag: tags.heading, color: 'var(--syntax-heading)', fontWeight: '650' },
  { tag: [tags.keyword, tags.modifier, tags.operatorKeyword], color: 'var(--syntax-keyword)' },
  { tag: [tags.atom, tags.bool, tags.number], color: 'var(--syntax-number)' },
  { tag: [tags.string, tags.inserted], color: 'var(--syntax-string)' },
  { tag: [tags.comment, tags.quote], color: 'var(--syntax-comment)', fontStyle: 'italic' },
  { tag: tags.variableName, color: 'var(--syntax-variable)' },
  { tag: [tags.typeName, tags.className, tags.namespace], color: 'var(--syntax-type)' },
  { tag: [tags.propertyName, tags.attributeName, tags.labelName], color: 'var(--syntax-property)' },
  { tag: [tags.link, tags.url], color: 'var(--syntax-link)', textDecoration: 'underline' },
  { tag: [tags.meta, tags.processingInstruction], color: 'var(--syntax-meta)' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.invalid, color: 'var(--syntax-invalid)', textDecoration: 'underline wavy' },
])

function makeId(prefix = 'document') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function welcomeDocument() {
  return {
    id: 'welcome', filePath: null, fileName: 'Добро пожаловать.md', content: WELCOME,
    savedContent: WELCOME, mode: 'reader', isWelcome: true, modifiedAt: null,
  }
}

function fileDocument(file, previous = {}) {
  return {
    id: previous.id || makeId(),
    filePath: file.filePath,
    fileName: file.name,
    content: file.content,
    savedContent: file.content,
    mode: previous.mode || 'reader',
    isWelcome: false,
    modifiedAt: file.modifiedAt || Date.now(),
  }
}

function untitledDocument(index) {
  const name = index > 1 ? `Без названия ${index}.md` : 'Без названия.md'
  return {
    id: makeId('untitled'), filePath: null, fileName: name, content: '', savedContent: '',
    mode: 'editor', isWelcome: false, modifiedAt: null,
  }
}

function isDirty(document) {
  return document.content !== document.savedContent
}

function slugify(value) {
  return String(value).toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-')
}

function extractText(children) {
  return Array.isArray(children) ? children.map(extractText).join('') : String(children ?? '')
}

function buildOutline(value) {
  return value.split('\n').flatMap((line, index) => {
    const match = /^(#{1,4})\s+(.+?)\s*#*$/.exec(line)
    if (!match) return []
    const title = match[2].replace(/\[([^\]]+)\]\([^)]*\)|[*_`~]/g, '$1').trim()
    return [{ level: match[1].length, title, id: slugify(title), line: index + 1 }]
  })
}

function getStats(value) {
  const words = value.trim() ? value.trim().split(/\s+/u).length : 0
  return { words, chars: value.length, lines: value.split('\n').length, minutes: Math.max(1, Math.ceil(words / 210)) }
}

function findTextMatches(value, query) {
  if (!query) return []
  const haystack = value.toLocaleLowerCase('ru-RU')
  const needle = query.toLocaleLowerCase('ru-RU')
  const matches = []
  let from = 0
  while (from <= haystack.length - needle.length) {
    const start = haystack.indexOf(needle, from)
    if (start === -1) break
    matches.push({ start, end: start + needle.length })
    from = start + needle.length
  }
  return matches
}

function buildReaderSearchRanges(root, query) {
  if (!root || !query) return []
  const segments = []
  let text = ''
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => node.parentElement?.closest('.document-end,.code-caption')
      ? NodeFilter.FILTER_REJECT
      : NodeFilter.FILTER_ACCEPT,
  })
  let node = walker.nextNode()
  while (node) {
    if (node.data) {
      const start = text.length
      text += node.data
      segments.push({ node, start, end: text.length })
    }
    node = walker.nextNode()
  }

  return findTextMatches(text, query).flatMap((match) => {
    const startSegment = segments.find((segment) => match.start >= segment.start && match.start < segment.end)
    const endSegment = segments.find((segment) => match.end > segment.start && match.end <= segment.end)
    if (!startSegment || !endSegment) return []
    const range = document.createRange()
    range.setStart(startSegment.node, match.start - startSegment.start)
    range.setEnd(endSegment.node, match.end - endSegment.start)
    return [range]
  })
}

function shortFolder(filePath) {
  if (!filePath) return 'Новый документ'
  const parts = filePath.split('/').filter(Boolean)
  if (parts.length <= 2) return filePath
  return `…/${parts.slice(-3, -1).join('/')}`
}

function formatRecentTime(value) {
  const date = new Date(value)
  const now = new Date()
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startDate = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const days = Math.round((startToday - startDate) / 86400000)
  if (days === 0) return `Сегодня, ${date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`
  if (days === 1) return 'Вчера'
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
}

function MarkdownHeading({ level, children }) {
  const Tag = `h${level}`
  return <Tag id={slugify(extractText(children))}>{children}</Tag>
}

function MarkdownPre({ children }) {
  const codeElement = Array.isArray(children) ? children[0] : children
  const code = String(codeElement?.props?.children ?? '').replace(/\n$/, '')
  const className = codeElement?.props?.className || ''
  const language = /language-(\w+)/.exec(className)?.[1]
  let highlighted = code
  try {
    highlighted = language && hljs.getLanguage(language)
      ? hljs.highlight(code, { language }).value
      : hljs.highlightAuto(code).value
  } catch { /* keep plain text */ }
  return (
    <div className="code-block">
      <div className="code-caption"><span>{language || 'code'}</span><span>{code.split('\n').length} lines</span></div>
      <pre><code className="hljs" dangerouslySetInnerHTML={{ __html: highlighted }} /></pre>
    </div>
  )
}

function IconButton({ label, active, children, className = '', ...props }) {
  return (
    <button className={`icon-button ${active ? 'active' : ''} ${className}`} aria-label={label} title={label} {...props}>
      {children}<span className="tooltip">{label}</span>
    </button>
  )
}

function App() {
  const [documents, setDocuments] = useState([welcomeDocument()])
  const [activeId, setActiveId] = useState('welcome')
  const [recentFiles, setRecentFiles] = useState([])
  const [libraryOpen, setLibraryOpen] = useState(true)
  const [outlineOpen, setOutlineOpen] = useState(true)
  const [libraryQuery, setLibraryQuery] = useState('')
  const [theme, setTheme] = useState(() => localStorage.getItem('folio-theme') || 'light')
  const editorExtensions = useMemo(() => [
    markdown({ base: markdownLanguage }),
    EditorView.lineWrapping,
    createSourceTheme(theme === 'dark'),
    syntaxHighlighting(sourceHighlightStyle),
    placeholder('Начните писать…'),
  ], [theme])
  const [toast, setToast] = useState(null)
  const [scrollProgress, setScrollProgress] = useState(0)
  const [showBackToTop, setShowBackToTop] = useState(false)
  const [findOpen, setFindOpen] = useState(false)
  const [findQuery, setFindQuery] = useState('')
  const [findIndex, setFindIndex] = useState(0)
  const [findCount, setFindCount] = useState(0)
  const [sessionReady, setSessionReady] = useState(false)
  const documentsRef = useRef(documents)
  const activeIdRef = useRef(activeId)
  const restoreStartedRef = useRef(false)
  // An `open-file` from Finder and the session restore both rewrite the whole
  // document list, and on a cold launch they land in the same tick. The restore
  // resolves last and would replace the just-opened file with the previous
  // session, so paths that arrive before the restore settles wait here and are
  // applied on top of the restored set instead of racing it.
  const sessionReadyRef = useRef(false)
  const pendingPathsRef = useRef([])
  const draggedIdRef = useRef(null)
  const scrollRef = useRef(null)
  const scrollPositionsRef = useRef({})
  const editorRef = useRef(null)
  const findInputRef = useRef(null)
  const findPreviousFocusRef = useRef(null)
  const readerSearchRangesRef = useRef([])
  const editorSearchMatchesRef = useRef([])

  const activeDocument = documents.find((document) => document.id === activeId) || documents[0]
  const dirty = isDirty(activeDocument)
  const mode = activeDocument.mode
  const outline = useMemo(() => buildOutline(activeDocument.content), [activeDocument.content])
  const stats = useMemo(() => getStats(activeDocument.content), [activeDocument.content])
  const openPaths = useMemo(() => new Set(documents.map((document) => document.filePath).filter(Boolean)), [documents])
  const filteredDocuments = useMemo(() => {
    const query = libraryQuery.trim().toLocaleLowerCase('ru-RU')
    if (!query) return documents
    return documents.filter((document) => `${document.fileName} ${document.filePath || ''}`.toLocaleLowerCase('ru-RU').includes(query))
  }, [documents, libraryQuery])
  const filteredRecent = useMemo(() => {
    const query = libraryQuery.trim().toLocaleLowerCase('ru-RU')
    if (!query) return recentFiles
    return recentFiles.filter((file) => `${file.name} ${file.filePath}`.toLocaleLowerCase('ru-RU').includes(query))
  }, [libraryQuery, recentFiles])

  const commitDocuments = useCallback((next) => {
    documentsRef.current = next
    setDocuments(next)
  }, [])

  const commitActiveId = useCallback((id) => {
    activeIdRef.current = id
    setActiveId(id)
  }, [])

  const notify = useCallback((message, kind = 'success', action = null) => {
    setToast({ message, kind, action, id: Date.now() })
  }, [])

  const touchRecent = useCallback((document) => {
    if (!document?.filePath) return
    setRecentFiles((current) => [
      { filePath: document.filePath, name: document.fileName, lastOpened: new Date().toISOString() },
      ...current.filter((item) => item.filePath !== document.filePath),
    ].slice(0, 14))
  }, [])

  // Removing a file from the recent list touches history only — the file stays
  // on disk and an open tab for it stays open. It is a one-click action on a
  // dense list, so it is undoable rather than confirmed: the entry goes back at
  // the exact position it held.
  const forgetRecent = useCallback((file) => {
    const index = recentFiles.findIndex((item) => item.filePath === file.filePath)
    if (index === -1) return
    setRecentFiles((current) => current.filter((item) => item.filePath !== file.filePath))
    notify(`${file.name} убран из недавних`, 'success', {
      label: 'Вернуть',
      run: () => setRecentFiles((current) => {
        if (current.some((item) => item.filePath === file.filePath)) return current
        const restored = [...current]
        restored.splice(Math.min(index, restored.length), 0, file)
        return restored
      }),
    })
  }, [notify, recentFiles])

  const updateDocument = useCallback((id, patch) => {
    const next = documentsRef.current.map((document) => {
      if (document.id !== id) return document
      return { ...document, ...(typeof patch === 'function' ? patch(document) : patch) }
    })
    commitDocuments(next)
  }, [commitDocuments])

  const activateDocument = useCallback((id) => {
    const document = documentsRef.current.find((item) => item.id === id)
    if (!document) return
    commitActiveId(id)
    touchRecent(document)
  }, [commitActiveId, touchRecent])

  useEffect(() => {
    documentsRef.current = documents
    activeIdRef.current = activeId
  }, [activeId, documents])

  // The reader pane is shared between documents, so the browser otherwise
  // carries its scrollTop into the document that has just replaced the old
  // one. Restore before paint: unseen documents have no saved position and
  // therefore always start at the top.
  useLayoutEffect(() => {
    if (!sessionReady || mode !== 'reader') {
      setScrollProgress(0)
      setShowBackToTop(false)
      return
    }
    const node = scrollRef.current
    if (!node) return
    const top = scrollPositionsRef.current[activeId] || 0
    node.scrollTo({ top, behavior: 'instant' })
    const max = node.scrollHeight - node.clientHeight
    setScrollProgress(max > 0 ? (Math.min(top, max) / max) * 100 : 0)
    setShowBackToTop(top > Math.max(320, node.clientHeight * 0.55))
  }, [activeId, mode, sessionReady])

  useEffect(() => {
    if (restoreStartedRef.current) return
    restoreStartedRef.current = true
    const restore = async () => {
      trace('restore:start')
      if (!window.folio?.loadSession) {
        sessionReadyRef.current = true
        setSessionReady(true)
        return
      }
      try {
        const session = await window.folio.loadSession()
        if (!session?.documents?.length) {
          if (session?.recentFiles) setRecentFiles(session.recentFiles)
          setLibraryOpen(session?.libraryOpen ?? true)
          setOutlineOpen(session?.outlineOpen ?? true)
          sessionReadyRef.current = true
          setSessionReady(true)
          return
        }
        const restored = (await Promise.all(session.documents.map(async (snapshot) => {
          if (!snapshot.filePath || isDirty(snapshot)) return snapshot
          try {
            const file = await window.folio.readFile(snapshot.filePath)
            return fileDocument(file, snapshot)
          } catch {
            return null
          }
        }))).filter(Boolean)
        const next = restored.length ? restored : [welcomeDocument()]
        trace('restore:commit', { documents: next.map((document) => document.fileName), replacing: documentsRef.current.map((document) => document.fileName) })
        commitDocuments(next)
        const requestedActive = next.some((document) => document.id === session.activeId) ? session.activeId : next[0].id
        commitActiveId(requestedActive)
        setRecentFiles(session.recentFiles || [])
        setLibraryOpen(session.libraryOpen ?? true)
        setOutlineOpen(session.outlineOpen ?? true)
      } catch (error) {
        notify(`Не удалось восстановить сессию: ${error.message}`, 'error')
      } finally {
        trace('restore:done')
        sessionReadyRef.current = true
        setSessionReady(true)
      }
    }
    restore()
  }, [commitActiveId, commitDocuments, notify])

  useEffect(() => {
    if (!sessionReady || !window.folio?.saveSession) return undefined
    const timer = window.setTimeout(() => {
      window.folio.saveSession({
        documents: documents.filter((document) => !document.isWelcome),
        activeId,
        recentFiles,
        libraryOpen,
        outlineOpen,
      }).catch(() => {})
    }, 650)
    return () => window.clearTimeout(timer)
  }, [activeId, documents, libraryOpen, outlineOpen, recentFiles, sessionReady])

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(null), toast.action ? 6000 : 2400)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('folio-theme', theme)
  }, [theme])

  useEffect(() => {
    window.folio?.setDocumentTitle({ name: activeDocument.fileName.replace(/\.[^.]+$/, ''), dirty })
  }, [activeDocument.fileName, dirty])

  const addFileDocuments = useCallback((files, showNotice = true) => {
    if (!files?.length) return
    let next = documentsRef.current.filter((document) => !document.isWelcome)
    let lastId = activeIdRef.current
    let added = 0
    files.forEach((file) => {
      const existing = next.find((document) => document.filePath === file.filePath)
      if (existing) {
        lastId = existing.id
      } else {
        const document = fileDocument(file)
        next.push(document)
        lastId = document.id
        added += 1
      }
      touchRecent({ filePath: file.filePath, fileName: file.name })
    })
    trace('open-path:commit', { documents: next.map((document) => document.fileName), activeId: lastId })
    commitDocuments(next)
    commitActiveId(lastId)
    if (showNotice) notify(added > 1 ? `Открыто файлов: ${added}` : `Открыт ${files.at(-1).name}`)
  }, [commitActiveId, commitDocuments, notify, touchRecent])

  const openDocuments = useCallback(async () => {
    try {
      const files = await window.folio?.openFiles()
      addFileDocuments(files)
    } catch (error) {
      notify(`Не удалось открыть файл: ${error.message}`, 'error')
    }
  }, [addFileDocuments, notify])

  const openDocumentAtPath = useCallback(async (filePath, showNotice = true) => {
    trace('open-path:handle', { filePath, open: documentsRef.current.map((document) => document.fileName) })
    const existing = documentsRef.current.find((document) => document.filePath === filePath)
    if (existing) {
      activateDocument(existing.id)
      return
    }
    try {
      const file = await window.folio?.readFile(filePath)
      if (file) addFileDocuments([file], showNotice)
    } catch (error) {
      setRecentFiles((current) => current.filter((item) => item.filePath !== filePath))
      notify(`Файл больше недоступен: ${error.message}`, 'error')
    }
  }, [activateDocument, addFileDocuments, notify])

  const createDocument = useCallback(() => {
    const untitledCount = documentsRef.current.filter((document) => !document.filePath && !document.isWelcome).length
    const document = untitledDocument(untitledCount + 1)
    const next = [...documentsRef.current.filter((item) => !item.isWelcome), document]
    commitDocuments(next)
    commitActiveId(document.id)
    setLibraryOpen(true)
  }, [commitActiveId, commitDocuments])

  const saveDocument = useCallback(async (id = activeIdRef.current, forceSaveAs = false) => {
    const document = documentsRef.current.find((item) => item.id === id)
    if (!document || !window.folio) return false
    try {
      const result = forceSaveAs || !document.filePath
        ? await window.folio.saveFileAs({ filePath: document.filePath, content: document.content, suggestedName: document.fileName })
        : await window.folio.saveFile({ filePath: document.filePath, content: document.content })
      if (!result) return false
      const next = documentsRef.current
        .filter((item) => item.id === id || item.filePath !== result.filePath)
        .map((item) => item.id === id ? {
          ...item, filePath: result.filePath, fileName: result.name,
          savedContent: item.content, isWelcome: false, modifiedAt: result.savedAt,
        } : item)
      commitDocuments(next)
      const saved = next.find((item) => item.id === id)
      touchRecent(saved)
      notify('Сохранено')
      return true
    } catch (error) {
      notify(`Не удалось сохранить: ${error.message}`, 'error')
      return false
    }
  }, [commitDocuments, notify, touchRecent])

  const saveAllDocuments = useCallback(async () => {
    const candidates = documentsRef.current.filter((document) => isDirty(document) && document.filePath)
    for (const document of candidates) await saveDocument(document.id, false)
    const active = documentsRef.current.find((document) => document.id === activeIdRef.current)
    if (active && isDirty(active) && !active.filePath) await saveDocument(active.id, true)
    if (candidates.length > 1) notify(`Сохранено документов: ${candidates.length}`)
  }, [notify, saveDocument])

  const closeDocument = useCallback((id = activeIdRef.current) => {
    const current = documentsRef.current
    const index = current.findIndex((document) => document.id === id)
    if (index < 0) return
    const closing = current[index]
    if (isDirty(closing) && !window.confirm(`В «${closing.fileName}» есть несохранённые изменения.\n\nЗакрыть документ и отбросить их?`)) return
    let next = current.filter((document) => document.id !== id)
    if (!next.length) next = [welcomeDocument()]
    commitDocuments(next)
    if (activeIdRef.current === id) commitActiveId(next[Math.min(index, next.length - 1)].id)
  }, [commitActiveId, commitDocuments])

  const cycleDocument = useCallback((direction) => {
    const current = documentsRef.current
    if (current.length < 2) return
    const index = current.findIndex((document) => document.id === activeIdRef.current)
    const nextIndex = (index + direction + current.length) % current.length
    activateDocument(current[nextIndex].id)
  }, [activateDocument])

  const reopenRecent = useCallback(() => {
    const recent = recentFiles.find((file) => !documentsRef.current.some((document) => document.filePath === file.filePath)) || recentFiles[0]
    if (recent) openDocumentAtPath(recent.filePath)
    else notify('В истории пока нет документов', 'error')
  }, [notify, openDocumentAtPath, recentFiles])

  const setMode = useCallback((nextMode) => {
    updateDocument(activeIdRef.current, { mode: nextMode })
  }, [updateDocument])

  const openFind = useCallback(() => {
    if (!findOpen) findPreviousFocusRef.current = document.activeElement
    setFindOpen(true)
    window.requestAnimationFrame(() => {
      findInputRef.current?.focus()
      findInputRef.current?.select()
    })
  }, [findOpen])

  const closeFind = useCallback(() => {
    setFindOpen(false)
    const previous = findPreviousFocusRef.current
    window.requestAnimationFrame(() => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    })
  }, [])

  const moveFind = useCallback((direction) => {
    if (!findOpen) openFind()
    setFindIndex((current) => findCount ? (current + direction + findCount) % findCount : 0)
  }, [findCount, findOpen, openFind])

  useEffect(() => {
    const highlights = window.CSS?.highlights
    highlights?.delete('folio-search-match')
    highlights?.delete('folio-search-current')
    readerSearchRangesRef.current = []
    editorSearchMatchesRef.current = []

    if (!findOpen || !findQuery) {
      setFindCount(0)
      setFindIndex(0)
      return undefined
    }

    const matches = mode === 'reader'
      ? buildReaderSearchRanges(scrollRef.current?.querySelector('.markdown-body'), findQuery)
      : findTextMatches(activeDocument.content, findQuery)

    if (mode === 'reader') {
      readerSearchRangesRef.current = matches
      if (matches.length && highlights && window.Highlight) {
        highlights.set('folio-search-match', new window.Highlight(...matches))
      }
    } else {
      editorSearchMatchesRef.current = matches
    }

    setFindCount(matches.length)
    setFindIndex((current) => matches.length ? Math.min(current, matches.length - 1) : 0)
    return () => {
      highlights?.delete('folio-search-match')
      highlights?.delete('folio-search-current')
    }
  }, [activeDocument.content, activeDocument.id, findOpen, findQuery, mode, sessionReady])

  useEffect(() => {
    const highlights = window.CSS?.highlights
    highlights?.delete('folio-search-current')
    if (!findOpen || !findQuery || !findCount) return undefined

    if (mode === 'reader') {
      const range = readerSearchRangesRef.current[findIndex]
      if (!range) return undefined
      if (highlights && window.Highlight) highlights.set('folio-search-current', new window.Highlight(range))
      const frame = window.requestAnimationFrame(() => {
        const pane = scrollRef.current
        if (!pane) return
        const matchRect = range.getBoundingClientRect()
        const paneRect = pane.getBoundingClientRect()
        const searchBarClearance = 64
        if (matchRect.top < paneRect.top + searchBarClearance || matchRect.bottom > paneRect.bottom - 28) {
          const top = pane.scrollTop + matchRect.top - paneRect.top - Math.min(pane.clientHeight * 0.32, 220)
          pane.scrollTo({ top: Math.max(0, top) })
        }
      })
      return () => {
        window.cancelAnimationFrame(frame)
        highlights?.delete('folio-search-current')
      }
    }

    const match = editorSearchMatchesRef.current[findIndex]
    const view = editorRef.current?.view
    if (match && view) {
      view.dispatch({
        selection: { anchor: match.start, head: match.end },
        effects: EditorView.scrollIntoView(match.start, { y: 'center' }),
      })
    }
    return undefined
  }, [activeDocument.content, activeDocument.id, findCount, findIndex, findOpen, findQuery, mode])

  useEffect(() => {
    const handleFindKeys = (event) => {
      const modifier = event.metaKey || event.ctrlKey
      const key = event.key.toLowerCase()
      if (modifier && !event.altKey && key === 'f') {
        event.preventDefault()
        openFind()
      } else if (modifier && !event.altKey && key === 'g') {
        event.preventDefault()
        moveFind(event.shiftKey ? -1 : 1)
      } else if (findOpen && event.key === 'Escape') {
        event.preventDefault()
        closeFind()
      }
    }
    window.addEventListener('keydown', handleFindKeys)
    return () => window.removeEventListener('keydown', handleFindKeys)
  }, [closeFind, findOpen, moveFind, openFind])

  useEffect(() => {
    const cleanupMenu = window.folio?.onMenuCommand((command) => {
      if (command === 'new') createDocument()
      if (command === 'open') openDocuments()
      if (command === 'reopen-recent') reopenRecent()
      if (command === 'save') saveDocument()
      if (command === 'save-as') saveDocument(activeIdRef.current, true)
      if (command === 'save-all') saveAllDocuments()
      if (command === 'close') closeDocument()
      if (command === 'find') openFind()
      if (command === 'find-next') moveFind(1)
      if (command === 'find-previous') moveFind(-1)
      if (command === 'reader') setMode('reader')
      if (command === 'editor') setMode('editor')
      if (command === 'library') setLibraryOpen((value) => !value)
      if (command === 'outline') setOutlineOpen((value) => !value)
      if (command === 'next-tab') cycleDocument(1)
      if (command === 'previous-tab') cycleDocument(-1)
    })
    const cleanupPath = window.folio?.onOpenPath((filePath) => {
      if (!sessionReadyRef.current) {
        trace('open-path:defer', { filePath })
        pendingPathsRef.current.push(filePath)
        return
      }
      openDocumentAtPath(filePath)
    })
    return () => { cleanupMenu?.(); cleanupPath?.() }
  }, [closeDocument, createDocument, cycleDocument, moveFind, openDocumentAtPath, openDocuments, openFind, reopenRecent, saveAllDocuments, saveDocument, setMode])

  // Drains paths that arrived while the session was still loading. Sequential
  // so each open sees the document list the previous one committed.
  useEffect(() => {
    if (!sessionReady || !pendingPathsRef.current.length) return
    const pending = pendingPathsRef.current.splice(0)
    trace('open-path:drain', { pending })
    pending.reduce(
      (chain, filePath) => chain.then(() => openDocumentAtPath(filePath)),
      Promise.resolve(),
    )
  }, [openDocumentAtPath, sessionReady])

  useEffect(() => {
    const preventClose = (event) => {
      if (!documents.some(isDirty)) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', preventClose)
    return () => window.removeEventListener('beforeunload', preventClose)
  }, [documents])

  const handleReaderScroll = (event) => {
    const node = event.currentTarget
    const max = node.scrollHeight - node.clientHeight
    scrollPositionsRef.current[activeId] = node.scrollTop
    setScrollProgress(max > 0 ? (node.scrollTop / max) * 100 : 0)
    setShowBackToTop(node.scrollTop > Math.max(320, node.clientHeight * 0.55))
  }

  const scrollToDocumentTop = () => {
    // The pane's CSS supplies smooth scrolling and disables it automatically
    // when the operating system asks for reduced motion.
    scrollRef.current?.scrollTo({ top: 0 })
  }

  const jumpToHeading = (item) => {
    setMode('reader')
    window.requestAnimationFrame(() => document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const reorderDocument = (targetId) => {
    const sourceId = draggedIdRef.current
    if (!sourceId || sourceId === targetId) return
    const next = [...documentsRef.current]
    const sourceIndex = next.findIndex((document) => document.id === sourceId)
    const targetIndex = next.findIndex((document) => document.id === targetId)
    const [moved] = next.splice(sourceIndex, 1)
    next.splice(targetIndex, 0, moved)
    commitDocuments(next)
    draggedIdRef.current = null
  }

  if (!sessionReady) {
    return <div className="boot-screen"><span className="brand-page"><span>F</span></span><p>Возвращаем ваши документы…</p></div>
  }

  return (
    <div className="app-shell">
      <aside className="rail">
        <button className="brand-mark" aria-label="Folio" onClick={() => setMode('reader')}><span className="brand-page"><span>F</span></span></button>
        <div className="rail-actions">
          <IconButton label="Документы · ⌘⇧L" active={libraryOpen} onClick={() => setLibraryOpen(!libraryOpen)}><Files size={19} strokeWidth={1.8} /></IconButton>
          <IconButton label="Открыть файлы · ⌘O" onClick={openDocuments}><FolderOpen size={19} strokeWidth={1.8} /></IconButton>
        </div>
        <div className="rail-bottom">
          <IconButton label={theme === 'light' ? 'Тёмная тема' : 'Светлая тема'} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}</IconButton>
          <IconButton label="О Folio" onClick={() => notify('Folio 0.2 · Несколько документов, один спокойный стол')}><CircleHelp size={18} /></IconButton>
        </div>
      </aside>

      {libraryOpen && (
        <aside className="library-panel">
          <div className="library-titlebar">
            <h2>Документы</h2>
            <button onClick={() => setLibraryOpen(false)} aria-label="Скрыть документы"><PanelLeftClose size={16} /></button>
          </div>
          <div className="library-actions">
            <button onClick={createDocument}><FilePlus2 size={15} /><span>Новый</span><kbd>⌘N</kbd></button>
            <button onClick={openDocuments}><FolderOpen size={15} /><span>Открыть</span></button>
          </div>
          <div className="library-search">
            <Search size={13} />
            <input value={libraryQuery} onChange={(event) => setLibraryQuery(event.target.value)} placeholder="Найти документ" aria-label="Найти документ" />
            {libraryQuery && <button onClick={() => setLibraryQuery('')} aria-label="Очистить поиск"><X size={12} /></button>}
          </div>

          <section className="library-section open-section">
            <div className="section-label"><span>Открыты сейчас</span><b>{documents.length}</b></div>
            <div className="library-list">
              {filteredDocuments.map((document) => (
                <div key={document.id} className={`library-row ${document.id === activeId ? 'active' : ''}`}>
                  <button className="library-file" onClick={() => activateDocument(document.id)}>
                    <span className="library-file-icon"><FileText size={14} />{isDirty(document) && <i />}</span>
                    <span className="library-file-copy"><strong>{document.fileName.replace(/\.[^.]+$/, '')}</strong><small>{shortFolder(document.filePath)}</small></span>
                  </button>
                  <button className="library-row-close" onClick={() => closeDocument(document.id)} aria-label={`Закрыть ${document.fileName}`}><X size={13} /></button>
                </div>
              ))}
            </div>
          </section>

          <section className="library-section recent-section">
            <div className="section-label"><span><History size={12} />Недавние</span><small>⌘⇧T</small></div>
            <div className="library-list">
              {filteredRecent.length ? filteredRecent.map((file) => (
                <div key={file.filePath} className="library-row recent-row">
                  <button className="library-file" onClick={() => openDocumentAtPath(file.filePath)}>
                    <span className="library-file-icon recent"><FileText size={13} /></span>
                    <span className="library-file-copy"><strong>{file.name.replace(/\.[^.]+$/, '')}</strong><small>{openPaths.has(file.filePath) ? 'Открыт сейчас' : formatRecentTime(file.lastOpened)}</small></span>
                  </button>
                  <div className="row-actions">
                    <button className="row-action" onClick={() => window.folio?.revealFile(file.filePath)} aria-label={`Показать ${file.name} в Finder`} title="Показать в Finder"><FolderOpen size={12} /></button>
                    <button className="row-action forget" onClick={() => forgetRecent(file)} aria-label={`Убрать ${file.name} из недавних`} title="Убрать из недавних"><X size={13} /></button>
                  </div>
                </div>
              )) : <p className="library-empty">{libraryQuery ? 'Ничего не найдено' : 'Открытые файлы появятся здесь и останутся под рукой.'}</p>}
            </div>
          </section>
          <div className="library-footnote"><span className="pulse-dot" />Сессия сохраняется локально</div>
        </aside>
      )}

      <main className="workspace">
        <header className="topbar">
          <div className="document-identity" title={activeDocument.filePath || activeDocument.fileName}>
            <span className="file-glyph"><FileText size={13} strokeWidth={1.9} /></span>
            <h1>{activeDocument.fileName.replace(/\.(md|markdown|mdown|mkd|txt)$/i, '')}</h1>
            {dirty && <span className="dirty-dot" title="Есть несохранённые изменения" />}
            <span className="file-path">{shortFolder(activeDocument.filePath) === 'Новый документ'
              ? (activeDocument.isWelcome ? 'Пример документа' : 'Ещё не сохранён')
              : shortFolder(activeDocument.filePath)}</span>
          </div>
          <div className="topbar-actions">
            <div className="mode-switch" aria-label="Режим документа">
              <button className={mode === 'reader' ? 'selected' : ''} onClick={() => setMode('reader')}><BookOpen size={14} /> Читать</button>
              <button className={mode === 'editor' ? 'selected' : ''} onClick={() => setMode('editor')}><PencilLine size={14} /> Исходник</button>
            </div>
            <button className={`save-button ${dirty ? 'attention' : ''}`} onClick={() => saveDocument()} disabled={!dirty && !!activeDocument.filePath}>
              {dirty ? <Save size={15} /> : <Check size={15} />}{dirty ? 'Сохранить' : 'Сохранено'}{dirty && <kbd>⌘S</kbd>}
            </button>
            <span className="topbar-divider" aria-hidden="true" />
            <IconButton className="top-icon" label={outlineOpen ? 'Скрыть структуру' : 'Показать структуру'} onClick={() => setOutlineOpen(!outlineOpen)}>{outlineOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}</IconButton>
          </div>
        </header>

        {documents.length > 1 && (
        <div className="tab-strip">
          <div className="tab-scroll" role="tablist" aria-label="Открытые документы">
            {documents.map((document) => (
              <div
                key={document.id}
                className={`document-tab ${document.id === activeId ? 'active' : ''}`}
                role="tab"
                aria-selected={document.id === activeId}
                tabIndex={document.id === activeId ? 0 : -1}
                draggable
                onDragStart={() => { draggedIdRef.current = document.id }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => reorderDocument(document.id)}
                onClick={() => activateDocument(document.id)}
                onAuxClick={(event) => { if (event.button === 1) closeDocument(document.id) }}
                title={document.filePath || document.fileName}
              >
                <FileText size={12} />
                <span>{document.fileName.replace(/\.[^.]+$/, '')}</span>
                <button className={`tab-close ${isDirty(document) ? 'dirty' : ''}`} onClick={(event) => { event.stopPropagation(); closeDocument(document.id) }} aria-label={`Закрыть ${document.fileName}`}>
                  {isDirty(document) && <i className="tab-dirty" />}
                  <X className="tab-close-x" size={12} />
                </button>
              </div>
            ))}
          </div>
          <button className="tab-add" onClick={createDocument} aria-label="Новый документ" title="Новый документ · ⌘N"><Plus size={15} /></button>
        </div>
        )}

        <div className={`document-area ${outlineOpen ? 'with-outline' : ''}`}>
          <div className="reading-progress" style={{ width: `${scrollProgress}%` }} />
          <div className="content-stage">
            {findOpen && (
              <div className={`find-bar ${findQuery && !findCount ? 'no-results' : ''}`} role="search">
                <div className="find-field">
                  <Search size={14} strokeWidth={1.8} aria-hidden="true" />
                  <input
                    ref={findInputRef}
                    type="text"
                    value={findQuery}
                    onChange={(event) => { setFindQuery(event.target.value); setFindIndex(0) }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') { event.preventDefault(); moveFind(event.shiftKey ? -1 : 1) }
                      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeFind() }
                    }}
                    placeholder="Найти в документе"
                    aria-label="Поиск в документе"
                    autoComplete="off"
                    spellCheck="false"
                  />
                </div>
                <span className="find-count" aria-live="polite">
                  {findQuery ? (findCount ? `${findIndex + 1} из ${findCount}` : 'Нет совпадений') : ''}
                </span>
                <div className="find-actions">
                  <button type="button" onClick={() => moveFind(-1)} disabled={!findCount} aria-label="Предыдущее совпадение" title="Предыдущее совпадение · ⇧↩"><ChevronUp size={14} /></button>
                  <button type="button" onClick={() => moveFind(1)} disabled={!findCount} aria-label="Следующее совпадение" title="Следующее совпадение · ↩"><ChevronDown size={14} /></button>
                  <span className="find-divider" />
                  <button type="button" onClick={closeFind} aria-label="Закрыть поиск" title="Закрыть поиск · Esc"><X size={14} /></button>
                </div>
              </div>
            )}
            <section className={`content-pane ${mode}`} ref={scrollRef} onScroll={mode === 'reader' ? handleReaderScroll : undefined}>
              {mode === 'reader' ? (
                <article className="markdown-body" key={`${activeDocument.id}-reader`}>
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      h1: (props) => <MarkdownHeading level={1} {...props} />,
                      h2: (props) => <MarkdownHeading level={2} {...props} />,
                      h3: (props) => <MarkdownHeading level={3} {...props} />,
                      h4: (props) => <MarkdownHeading level={4} {...props} />,
                      pre: MarkdownPre,
                      a: ({ href, children, ...props }) => <a href={href} {...props} onClick={(event) => {
                        if (/^https?:|^mailto:/.test(href || '')) { event.preventDefault(); window.folio?.openExternal(href) }
                      }}>{children}</a>,
                    }}
                  >{activeDocument.content}</ReactMarkdown>
                  <div className="document-end"><span /><span>Конец документа</span><span /></div>
                </article>
              ) : (
                <div className={`editor-shell ${activeDocument.content ? '' : 'is-empty'}`} key={`${activeDocument.id}-editor`}>
                  <CodeMirror
                    ref={editorRef}
                    value={activeDocument.content}
                    height="100%"
                    extensions={editorExtensions}
                    onChange={(content) => updateDocument(activeDocument.id, { content })}
                    basicSetup={{ highlightActiveLine: true, highlightActiveLineGutter: true, foldGutter: false }}
                    aria-label="Редактор Markdown"
                  />
                </div>
              )}
            </section>
            {mode === 'reader' && (
              <button
                type="button"
                className={`back-to-top ${showBackToTop ? 'visible' : ''}`}
                onClick={scrollToDocumentTop}
                aria-label="Вернуться в начало документа"
                aria-hidden={!showBackToTop}
                tabIndex={showBackToTop ? 0 : -1}
                title="В начало документа"
              >
                <ArrowUp size={16} strokeWidth={1.8} />
              </button>
            )}
          </div>

          {outlineOpen && (
            <aside className="outline-panel">
              <div className="outline-header"><div><ListTree size={14} /><span>Структура</span></div><button onClick={() => setOutlineOpen(false)} aria-label="Закрыть структуру"><X size={14} /></button></div>
              <nav className="outline-list" aria-label="Содержание документа">
                {outline.length ? outline.map((item, index) => (
                  <button key={`${item.line}-${index}`} className={`outline-item level-${item.level}`} onClick={() => jumpToHeading(item)} title={`Строка ${item.line}`}><ChevronRight size={12} /><span>{item.title}</span></button>
                )) : <p className="outline-empty">Добавьте заголовки, чтобы быстро перемещаться по документу.</p>}
              </nav>
              <div className="document-stats">
                <div><Type size={14} /><span>{stats.words.toLocaleString('ru-RU')} слов</span></div>
                <div><Clock3 size={14} /><span>~{stats.minutes} мин чтения</span></div>
                <div><Hash size={14} /><span>{stats.lines.toLocaleString('ru-RU')} строк</span></div>
                <div><Code2 size={14} /><span>{stats.chars.toLocaleString('ru-RU')} знаков</span></div>
              </div>
              <div className="local-note"><Info size={14} /><span>Документ обрабатывается локально</span></div>
            </aside>
          )}
        </div>
      </main>

      {toast && (
        <div className={`toast ${toast.kind}`} key={toast.id} role="status">
          {toast.kind === 'error' ? <Info size={16} /> : <Check size={16} />}
          <span>{toast.message}</span>
          {toast.action && (
            <button className="toast-action" onClick={() => { toast.action.run(); setToast(null) }}>
              <Undo2 size={13} />{toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default App
