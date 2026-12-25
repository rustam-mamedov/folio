import { useCallback, useLayoutEffect, useState } from 'react'

/**
 * Remembers how far each document was read. All documents share one scrolling
 * pane, which would otherwise carry its position from one to the next.
 *
 * @param {Map<string, number>} positions Scroll offset by document id.
 */
export function useReadingPosition(paneRef, documentId, positions) {
  const [progress, setProgress] = useState(0)
  const [isFarFromTop, setIsFarFromTop] = useState(false)

  const measure = useCallback(() => {
    const { scrollTop, scrollHeight, clientHeight } = paneRef.current
    const distance = scrollHeight - clientHeight
    setProgress(distance > 0 ? Math.min(1, scrollTop / distance) : 0)
    setIsFarFromTop(scrollTop > Math.max(320, clientHeight * 0.55))
  }, [paneRef])

  // Before paint, so the page never flashes at the wrong place.
  useLayoutEffect(() => {
    paneRef.current.scrollTo({ top: positions.get(documentId) ?? 0, behavior: 'instant' })
    measure()
  }, [documentId, measure, paneRef, positions])

  const onScroll = useCallback(() => {
    positions.set(documentId, paneRef.current.scrollTop)
    measure()
  }, [documentId, measure, paneRef, positions])

  return { progress, isFarFromTop, onScroll }
}
