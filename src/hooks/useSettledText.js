import { useEffect, useState } from 'react'

const PAUSE = 250

/**
 * The text of a document, updated only when typing pauses. For work that takes
 * noticeable time in long documents. Another document is returned at once.
 */
export function useSettledText({ id, content }) {
  const [settled, setSettled] = useState({ id, content })

  useEffect(() => {
    const timer = setTimeout(() => setSettled({ id, content }), PAUSE)
    return () => clearTimeout(timer)
  }, [content, id])

  return settled.id === id ? settled.content : content
}
