import { useEffect, useState, useSyncExternalStore } from 'react'

const STORAGE_KEY = 'folio-theme'
const systemIsDark = matchMedia('(prefers-color-scheme: dark)')

function subscribe(listener) {
  systemIsDark.addEventListener('change', listener)
  return () => systemIsDark.removeEventListener('change', listener)
}

/**
 * Follows the system until another theme is chosen in the app. Choosing the
 * theme of the system again goes back to following it.
 */
export function useTheme() {
  const systemTheme = useSyncExternalStore(subscribe, () => (systemIsDark.matches ? 'dark' : 'light'))
  const [choice, setChoice] = useState(() => localStorage.getItem(STORAGE_KEY))
  const theme = choice ?? systemTheme

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    if (next === systemTheme) localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, next)
    setChoice(next === systemTheme ? null : next)
  }
  return [theme, toggleTheme]
}
