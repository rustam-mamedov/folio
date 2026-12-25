import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react'
import { Transaction } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { createEditorState, themeSlot } from '../editor/createEditorState.js'
import { setFindHighlights } from '../editor/findHighlights.js'
import { editorTheme } from '../editor/theme.js'
import { findMatches } from '../lib/search.js'

/**
 * @typedef {object} EditorProps
 * @property {string} documentId
 * @property {boolean} isDark
 * @property {import('../hooks/useFindBar.js').Search} search
 * @property {Map<string, { state: import('@codemirror/state').EditorState, scroll: any }>} states
 *   Editor states of all open documents, so switching tabs or views loses
 *   neither the undo history nor the selection.
 * @property {string} text
 * @property {(text: string) => void} onChange
 */

/** CodeMirror for one document. */
export const SourceEditor = forwardRef(function SourceEditor(
  /** @type {EditorProps} */ { documentId, isDark, search, states, text, onChange },
  ref,
) {
  const hostRef = useRef(null)
  const viewRef = useRef(null)
  const onChangeRef = useRef(onChange)
  /** The text the editor and the store last agreed on. */
  const knownText = useRef(text)

  useLayoutEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useLayoutEffect(() => {
    const kept = states.get(documentId)
    const view = new EditorView({
      parent: hostRef.current,
      state: kept?.state ?? createEditorState(knownText.current),
      scrollTo: kept?.scroll,
      dispatchTransactions(transactions, editor) {
        editor.update(transactions)
        const isEdit = (transaction) => transaction.docChanged && !transaction.annotation(Transaction.remote)
        if (!transactions.some(isEdit)) return
        knownText.current = editor.state.doc.toString()
        onChangeRef.current(knownText.current)
      },
    })
    viewRef.current = view
    replaceText(view, knownText.current)
    view.focus()
    return () => {
      states.set(documentId, { state: view.state, scroll: view.scrollSnapshot() })
      view.destroy()
    }
  }, [documentId, states])

  // The file was changed by another program and reloaded.
  useLayoutEffect(() => {
    if (text === knownText.current) return
    knownText.current = text
    replaceText(viewRef.current, text)
  }, [text])

  useLayoutEffect(() => {
    viewRef.current.dispatch({ effects: themeSlot.reconfigure(editorTheme(isDark)) })
  }, [isDark])

  useEditorFind(viewRef, text, search)

  useImperativeHandle(ref, () => ({
    revealLine(line) {
      const view = viewRef.current
      const { from } = view.state.doc.line(Math.min(line, view.state.doc.lines))
      view.dispatch({
        selection: { anchor: from },
        effects: EditorView.scrollIntoView(from, { y: 'start', yMargin: 24 }),
      })
      view.focus()
    },
  }))

  return <div className="editor-shell content-pane" ref={hostRef} />
})

function replaceText(view, text) {
  const { doc } = view.state
  if (doc.length === text.length && doc.toString() === text) return
  view.dispatch({
    changes: { from: 0, to: doc.length, insert: text },
    annotations: Transaction.remote.of(true),
  })
}

function useEditorFind(viewRef, text, { query, index, request, onCount }) {
  const matches = useMemo(() => findMatches(text, query), [query, text])
  const revealed = useRef(request)

  useEffect(() => {
    onCount(matches.length)
    viewRef.current.dispatch({ effects: setFindHighlights.of({ matches, current: index }) })
  }, [index, matches, onCount, viewRef])

  useEffect(() => {
    if (revealed.current === request) return
    revealed.current = request
    const match = matches[index]
    if (!match) return
    viewRef.current.dispatch({
      selection: { anchor: match.start, head: match.end },
      effects: EditorView.scrollIntoView(match.start, { y: 'center' }),
    })
  }, [index, matches, request, viewRef])
}
