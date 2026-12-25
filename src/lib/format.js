const LOCALE = 'en-US'
const DAY = 24 * 60 * 60 * 1000

export const formatNumber = (value) => value.toLocaleString(LOCALE)

export const plural = (count, noun) => `${formatNumber(count)} ${noun}${count === 1 ? '' : 's'}`

/** The two folders around a file, which is usually enough to tell namesakes apart. */
export function shortFolder(filePath) {
  const folders = filePath.split('/').filter(Boolean).slice(0, -1)
  return folders.length > 2 ? `…/${folders.slice(-2).join('/')}` : `/${folders.join('/')}`
}

/** "Today, 14:32", "Yesterday" or "Nov 12". */
export function formatRecentTime(value, now = new Date()) {
  const date = new Date(value)
  // Calendar days, not 24-hour periods: 23:50 was "yesterday" ten minutes later.
  const days = Math.round((startOfDay(now) - startOfDay(date)) / DAY)
  if (days === 0) {
    return `Today, ${date.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`
  }
  if (days === 1) return 'Yesterday'
  return date.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })
}

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()

const WORDS_PER_MINUTE = 210

export function documentStats(text) {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0
  return {
    words,
    characters: text.length,
    lines: text.split('\n').length,
    minutes: Math.max(1, Math.ceil(words / WORDS_PER_MINUTE)),
  }
}
