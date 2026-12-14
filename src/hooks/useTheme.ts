import { useCallback, useEffect, useState } from 'react'
import { loadSettings, saveSettings } from '@/lib/storage'
import type { ThemeSetting } from '@/lib/types'

export type ResolvedTheme = 'light' | 'dark'

const META_COLORS: Record<ResolvedTheme, string> = {
  light: '#ffffff',
  dark: '#171717',
}

/** Light / dark / system theming, persisted to localStorage. */
export function useTheme() {
  const [setting, setSetting] = useState<ThemeSetting>(() => loadSettings().theme)
  const [systemDark, setSystemDark] = useState<boolean>(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
  )

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const resolved: ResolvedTheme =
    setting === 'system' ? (systemDark ? 'dark' : 'light') : setting

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolved === 'dark')
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', META_COLORS[resolved])
  }, [resolved])

  const setTheme = useCallback((next: ThemeSetting) => {
    setSetting(next)
    saveSettings({ theme: next })
  }, [])

  const toggle = useCallback(() => {
    setTheme(resolved === 'dark' ? 'light' : 'dark')
  }, [resolved, setTheme])

  return { setting, resolved, setTheme, toggle }
}
