import { track } from '@vercel/analytics'

export type AnalyticsEvent =
  | 'route_view'
  | 'page_created'
  | 'database_created'
  | 'task_created'
  | 'task_completed'
  | 'habit_check'
  | 'focus_logged'
  | 'favorite_added'
  | 'backup_exported'
  | 'backup_imported'
  | 'widget_added'
  | 'pwa_installed'

/**
 * Fire-and-forget product analytics (Vercel Web Analytics: cookieless,
 * aggregate only). Never throws and never blocks the UI; skipped in tests.
 */
export function trackEvent(
  name: AnalyticsEvent,
  props?: Record<string, string | number | boolean>,
): void {
  if (import.meta.env.MODE === 'test') return
  try {
    track(name, props)
  } catch {
    /* analytics must never break the app */
  }
}

/** True when the app runs as an installed PWA (home-screen app window). */
export function isStandalonePwa(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches
  )
}
