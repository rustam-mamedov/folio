import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { findRanges } from '../reader/textRanges.js'

const FIND_BAR_CLEARANCE = 64

/** Runs the find bar's search over the rendered page and highlights the result. */
export function useReaderFind(paneRef, text, { query, index, request, onCount }) {
  const [ranges, setRanges] = useState([])
  const revealed = useRef(0)

  useLayoutEffect(() => {
    const found = query ? findRanges(paneRef.current, query) : []
    setRanges(found)
    onCount(found.length)
  }, [onCount, paneRef, query, text])

  useEffect(() => {
    if (!ranges.length) return undefined
    CSS.highlights.set('folio-find-match', new Highlight(...ranges))
    CSS.highlights.set('folio-find-current', new Highlight(ranges[index] ?? ranges[0]))
    return () => {
      CSS.highlights.delete('folio-find-match')
      CSS.highlights.delete('folio-find-current')
    }
  }, [index, ranges])

  useEffect(() => {
    if (revealed.current === request || !ranges[index]) return
    revealed.current = request
    const pane = paneRef.current
    const paneBox = pane.getBoundingClientRect()
    const matchBox = ranges[index].getBoundingClientRect()
    if (matchBox.top >= paneBox.top + FIND_BAR_CLEARANCE && matchBox.bottom <= paneBox.bottom) return
    pane.scrollTo({ top: pane.scrollTop + matchBox.top - paneBox.top - pane.clientHeight * 0.3 })
  }, [index, paneRef, ranges, request])
}
