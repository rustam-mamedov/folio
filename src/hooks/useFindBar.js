import { useCallback, useMemo, useRef, useState } from 'react'

/**
 * @typedef {object} Search What the reader and the editor need to run and show a search.
 * @property {string} query Empty while the find bar is closed.
 * @property {number} index The current match.
 * @property {number} request
 * @property {(count: number) => void} onCount
 */

/**
 * State of the find bar. The reader and the editor search in different things,
 * so each runs its own search and reports the number of matches back.
 *
 * `request` grows when the user asks to be taken to a match. The views scroll
 * and select only then, never because the text changed while someone was typing.
 */
export function useFindBar() {
  const [state, setState] = useState({ open: false, query: '', index: 0, request: 0 })
  const [count, setCount] = useState(0)
  const inputRef = useRef(null)
  const previousFocus = useRef(null)

  const show = useCallback(() => {
    if (!inputRef.current) previousFocus.current = document.activeElement
    setState((current) => ({ ...current, open: true, request: current.request + 1 }))
    requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })
  }, [])

  const hide = useCallback(() => {
    setState((current) => ({ ...current, open: false }))
    requestAnimationFrame(() => previousFocus.current?.focus())
  }, [])

  const setQuery = useCallback((query) => {
    setState((current) => ({ ...current, query, index: 0, request: current.request + 1 }))
  }, [])

  const move = useCallback(
    (direction) => {
      if (!inputRef.current) {
        show()
        return
      }
      setState((current) => ({
        ...current,
        index: count ? (Math.min(current.index, count - 1) + direction + count) % count : 0,
        request: current.request + 1,
      }))
    },
    [count, show],
  )

  const { open, query, request } = state
  const index = Math.min(state.index, Math.max(0, count - 1))
  const activeQuery = open ? query : ''
  /** @type {Search} */
  const search = useMemo(
    () => ({ query: activeQuery, index, request, onCount: setCount }),
    [activeQuery, index, request],
  )
  return { open, query, index, count, search, inputRef, show, hide, setQuery, move }
}
