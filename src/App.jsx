import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorView } from '@codemirror/view'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import hljs from 'highlight.js'
import {
  BookOpen, Check, ChevronRight, CircleHelp, Clock3, Code2, FilePenLine,
  FileText, FolderOpen, Hash, Info, ListTree, Moon, PanelRightClose,
  PanelRightOpen, PencilLine, Save, Sun, Type, X,
} from 'lucide-react'

const WELCOME = `# Добро пожаловать в Folio

> Спокойное место для документов, идей и отчётов — без визуального шума.

Folio превращает обычный Markdown-файл в аккуратно свёрстанный документ. Откройте файл через **⌘O**, читайте его как статью, а когда понадобится что-то поправить — переключитесь в режим исходника.

## Всё нужное — рядом

- Красивый режим чтения с поддержкой таблиц, списков и блоков кода
- Чистый редактор исходного Markdown с подсветкой синтаксиса
- Сохранение в исходный файл по **⌘S**
- Навигация по заголовкам длинного документа

## Отчёты выглядят как отчёты

| Возможность | Статус | Комментарий |
| :-- | :--: | :-- |
| GitHub Flavored Markdown | ✓ | Таблицы, задачи, зачёркивание |
| Подсветка кода | ✓ | Автоматическое определение языка |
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

const sourceTheme = EditorView.theme({
  '&': { backgroundColor: 'transparent', color: 'var(--ink)', height: '100%' },
  '.cm-content': {
    caretColor: 'var(--accent)',
    fontFamily: '"SFMono-Regular", "Cascadia Code", Menlo, monospace',
    fontSize: '14px',
    lineHeight: '1.82',
    padding: '36px 24px 100px 8px',
  },
  '.cm-scroller': { overflow: 'auto', fontFamily: 'inherit' },
  '.cm-gutters': {
    backgroundColor: 'transparent', color: 'var(--muted-2)', border: 'none',
    padding: '36px 12px 100px 20px',
  },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--line-active)' },
  '.cm-activeLineGutter': { color: 'var(--muted)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: 'var(--selection) !important' },
  '.cm-cursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '.cm-line': { padding: '0 12px' },
  '.cm-foldPlaceholder': { background: 'var(--surface-2)', border: 'none', color: 'var(--muted)' },
  '&.cm-focused': { outline: 'none' },
}, { dark: false })

function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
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
  return {
    words,
    chars: value.length,
    lines: value.split('\n').length,
    minutes: Math.max(1, Math.ceil(words / 210)),
  }
}

function MarkdownHeading({ level, children }) {
  const Tag = `h${level}`
  const text = extractText(children)
  return <Tag id={slugify(text)}>{children}</Tag>
}

function MarkdownPre({ children }) {
  const codeElement = Array.isArray(children) ? children[0] : children
  const code = String(codeElement?.props?.children ?? '').replace(/\n$/, '')
  const className = codeElement?.props?.className || ''
  const language = /language-(\w+)/.exec(className || '')?.[1]
  let highlighted = code
  try {
    highlighted = language && hljs.getLanguage(language)
      ? hljs.highlight(code, { language }).value
      : hljs.highlightAuto(code).value
  } catch { /* keep plain text */ }
  return (
    <div className="code-block">
      <div className="code-caption"><span>{language || 'code'}</span><span>{code.split('\n').length} lines</span></div>
      <pre><code dangerouslySetInnerHTML={{ __html: highlighted }} /></pre>
    </div>
  )
}

function IconButton({ label, active, children, className = '', ...props }) {
  return (
    <button className={`icon-button ${active ? 'active' : ''} ${className}`} aria-label={label} title={label} {...props}>
      {children}
      <span className="tooltip">{label}</span>
    </button>
  )
}

function App() {
  const [content, setContent] = useState(WELCOME)
  const [savedContent, setSavedContent] = useState(WELCOME)
  const [filePath, setFilePath] = useState(null)
  const [fileName, setFileName] = useState('Добро пожаловать.md')
  const [mode, setMode] = useState('reader')
  const [outlineOpen, setOutlineOpen] = useState(true)
  const [theme, setTheme] = useState(() => localStorage.getItem('folio-theme') || 'light')
  const [toast, setToast] = useState(null)
  const [scrollProgress, setScrollProgress] = useState(0)
  const editorRef = useRef(null)
  const scrollRef = useRef(null)
  const dirty = content !== savedContent
  const outline = useMemo(() => buildOutline(content), [content])
  const stats = useMemo(() => getStats(content), [content])

  const notify = useCallback((message, kind = 'success') => {
    setToast({ message, kind, id: Date.now() })
  }, [])

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(null), 2400)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('folio-theme', theme)
  }, [theme])

  useEffect(() => {
    window.folio?.setDocumentTitle({ name: fileName.replace(/\.[^.]+$/, ''), dirty })
  }, [dirty, fileName])

  const confirmDiscard = useCallback(() => !dirty || window.confirm('В документе есть несохранённые изменения. Продолжить без сохранения?'), [dirty])

  const loadDocument = useCallback((document) => {
    if (!document) return
    setContent(document.content)
    setSavedContent(document.content)
    setFilePath(document.filePath)
    setFileName(document.name)
    setMode('reader')
    setScrollProgress(0)
    window.setTimeout(() => scrollRef.current?.scrollTo({ top: 0 }), 0)
    notify(`Открыт ${document.name}`)
  }, [notify])

  const openDocument = useCallback(async () => {
    if (!confirmDiscard()) return
    try {
      const document = await window.folio?.openFile()
      loadDocument(document)
    } catch (error) {
      notify(`Не удалось открыть файл: ${error.message}`, 'error')
    }
  }, [confirmDiscard, loadDocument, notify])

  const openDocumentAtPath = useCallback(async (path) => {
    if (!confirmDiscard()) return
    try {
      const document = await window.folio?.readFile(path)
      loadDocument(document)
    } catch (error) {
      notify(`Не удалось открыть файл: ${error.message}`, 'error')
    }
  }, [confirmDiscard, loadDocument, notify])

  const saveDocument = useCallback(async (forceSaveAs = false) => {
    try {
      const result = forceSaveAs || !filePath
        ? await window.folio?.saveFileAs({ filePath, content })
        : await window.folio?.saveFile({ filePath, content })
      if (!result) return
      setFilePath(result.filePath)
      setFileName(result.name)
      setSavedContent(content)
      notify('Сохранено')
    } catch (error) {
      notify(`Не удалось сохранить: ${error.message}`, 'error')
    }
  }, [content, filePath, notify])

  const closeDocument = useCallback(() => {
    if (!confirmDiscard()) return
    setContent(WELCOME)
    setSavedContent(WELCOME)
    setFilePath(null)
    setFileName('Добро пожаловать.md')
    setMode('reader')
  }, [confirmDiscard])

  useEffect(() => {
    const cleanupMenu = window.folio?.onMenuCommand((command) => {
      if (command === 'open') openDocument()
      if (command === 'save') saveDocument(false)
      if (command === 'save-as') saveDocument(true)
      if (command === 'close') closeDocument()
      if (command === 'reader') setMode('reader')
      if (command === 'editor') setMode('editor')
      if (command === 'outline') setOutlineOpen((value) => !value)
    })
    const cleanupPath = window.folio?.onOpenPath(openDocumentAtPath)
    return () => { cleanupMenu?.(); cleanupPath?.() }
  }, [closeDocument, openDocument, openDocumentAtPath, saveDocument])

  useEffect(() => {
    const preventClose = (event) => {
      if (!dirty) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', preventClose)
    return () => window.removeEventListener('beforeunload', preventClose)
  }, [dirty])

  const handleReaderScroll = (event) => {
    const node = event.currentTarget
    const max = node.scrollHeight - node.clientHeight
    setScrollProgress(max > 0 ? (node.scrollTop / max) * 100 : 0)
  }

  const jumpToHeading = (item) => {
    setMode('reader')
    window.requestAnimationFrame(() => {
      const heading = document.getElementById(item.id)
      heading?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  return (
    <div className="app-shell">
      <div className="reading-progress" style={{ width: `${scrollProgress}%` }} />

      <aside className="rail">
        <div className="traffic-spacer" />
        <button className="brand-mark" aria-label="Folio" onClick={() => setMode('reader')}>
          <span className="brand-page"><span>F</span></span>
        </button>
        <div className="rail-actions">
          <IconButton label="Открыть файл · ⌘O" onClick={openDocument}><FolderOpen size={19} strokeWidth={1.8} /></IconButton>
          <IconButton label="Режим чтения · ⌘1" active={mode === 'reader'} onClick={() => setMode('reader')}><BookOpen size={19} strokeWidth={1.8} /></IconButton>
          <IconButton label="Исходник · ⌘2" active={mode === 'editor'} onClick={() => setMode('editor')}><FilePenLine size={19} strokeWidth={1.8} /></IconButton>
        </div>
        <div className="rail-bottom">
          <IconButton label={theme === 'light' ? 'Тёмная тема' : 'Светлая тема'} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </IconButton>
          <IconButton label="О Folio" onClick={() => notify('Folio 0.1 · Сделано для спокойной работы')}><CircleHelp size={18} /></IconButton>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div className="document-identity">
            <div className="file-glyph"><FileText size={16} strokeWidth={1.8} /></div>
            <div className="file-title-wrap">
              <div className="file-title-row">
                <h1>{fileName.replace(/\.(md|markdown|mdown|mkd|txt)$/i, '')}</h1>
                {dirty && <span className="dirty-dot" title="Есть несохранённые изменения" />}
              </div>
              <p>{filePath || 'Пример документа · откройте свой файл'}</p>
            </div>
          </div>

          <div className="topbar-actions">
            <div className="mode-switch" aria-label="Режим документа">
              <button className={mode === 'reader' ? 'selected' : ''} onClick={() => setMode('reader')}><BookOpen size={14} /> Читать</button>
              <button className={mode === 'editor' ? 'selected' : ''} onClick={() => setMode('editor')}><PencilLine size={14} /> Исходник</button>
            </div>
            <button className={`save-button ${dirty ? 'attention' : ''}`} onClick={() => saveDocument(false)} disabled={!dirty && !!filePath}>
              {dirty ? <Save size={15} /> : <Check size={15} />}
              {dirty ? 'Сохранить' : 'Сохранено'}
              {dirty && <kbd>⌘S</kbd>}
            </button>
            <IconButton className="top-icon" label={outlineOpen ? 'Скрыть структуру' : 'Показать структуру'} onClick={() => setOutlineOpen(!outlineOpen)}>
              {outlineOpen ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}
            </IconButton>
          </div>
        </header>

        <div className={`document-area ${outlineOpen ? 'with-outline' : ''}`}>
          <section className={`content-pane ${mode}`} ref={scrollRef} onScroll={mode === 'reader' ? handleReaderScroll : undefined}>
            {mode === 'reader' ? (
              <article className="markdown-body">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    h1: (props) => <MarkdownHeading level={1} {...props} />,
                    h2: (props) => <MarkdownHeading level={2} {...props} />,
                    h3: (props) => <MarkdownHeading level={3} {...props} />,
                    h4: (props) => <MarkdownHeading level={4} {...props} />,
                    pre: MarkdownPre,
                    a: ({ href, children, ...props }) => (
                      <a href={href} {...props} onClick={(event) => {
                        if (/^https?:|^mailto:/.test(href || '')) {
                          event.preventDefault()
                          window.folio?.openExternal(href)
                        }
                      }}>{children}</a>
                    ),
                  }}
                >{content}</ReactMarkdown>
                <div className="document-end"><span /><span>Конец документа</span><span /></div>
              </article>
            ) : (
              <div className="editor-shell">
                <CodeMirror
                  value={content}
                  height="100%"
                  extensions={[markdown({ base: markdownLanguage }), EditorView.lineWrapping, sourceTheme]}
                  onChange={setContent}
                  basicSetup={{ highlightActiveLine: true, highlightActiveLineGutter: true, foldGutter: false }}
                  onCreateEditor={(view) => { editorRef.current = view }}
                  aria-label="Редактор Markdown"
                />
              </div>
            )}
          </section>

          {outlineOpen && (
            <aside className="outline-panel">
              <div className="outline-header">
                <div><ListTree size={15} /><span>Структура</span></div>
                <button onClick={() => setOutlineOpen(false)} aria-label="Закрыть структуру"><X size={15} /></button>
              </div>
              <nav className="outline-list" aria-label="Содержание документа">
                {outline.length ? outline.map((item, index) => (
                  <button
                    key={`${item.line}-${index}`}
                    className={`outline-item level-${item.level}`}
                    onClick={() => jumpToHeading(item)}
                    title={`Строка ${item.line}`}
                  >
                    <ChevronRight size={12} />
                    <span>{item.title}</span>
                  </button>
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
        </div>
      )}
    </div>
  )
}

export default App
