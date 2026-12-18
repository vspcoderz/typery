import type { FocusSession, Goal, Habit } from './workspaceTypes'

/** `YYYY-MM-DD` in local time. */
export function dateKey(input: Date | number = new Date()): string {
  const d = typeof input === 'number' ? new Date(input) : input
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, (m ?? 1) - 1, d ?? 1)
}

export function addDaysKey(key: string, days: number): string {
  const d = parseDateKey(key)
  d.setDate(d.getDate() + days)
  return dateKey(d)
}

/** Consecutive days checked ending today (or yesterday if today unchecked). */
export function habitStreak(habit: Habit, today = dateKey()): number {
  let cursor = habit.logs[today] ? today : addDaysKey(today, -1)
  if (!habit.logs[cursor]) return 0
  let streak = 0
  while (habit.logs[cursor]) {
    streak += 1
    cursor = addDaysKey(cursor, -1)
  }
  return streak
}

/** Fraction of the last `days` days checked (0..1). */
export function habitCompletion(habit: Habit, days = 28, today = dateKey()): number {
  let done = 0
  for (let i = 0; i < days; i++) {
    if (habit.logs[addDaysKey(today, -i)]) done += 1
  }
  return days === 0 ? 0 : done / days
}

/** Focus minutes whose session ended inside `[startTs, endTs)`. */
export function focusMinutesInRange(
  sessions: FocusSession[],
  startTs: number,
  endTs: number,
): number {
  return sessions
    .filter((s) => s.mode === 'focus' && s.endedAt >= startTs && s.endedAt < endTs)
    .reduce((sum, s) => sum + s.minutes, 0)
}

/** Minutes per day for the last `days` days, oldest first. */
export function focusMinutesPerDay(
  sessions: FocusSession[],
  days = 7,
  today = dateKey(),
): { date: string; minutes: number }[] {
  const out: { date: string; minutes: number }[] = []
  for (let i = days - 1; i >= 0; i--) {
    const date = addDaysKey(today, -i)
    // Calendar-day bounds, not fixed 24 h windows: a DST day is 23 or 25 h.
    const start = parseDateKey(date).getTime()
    const end = parseDateKey(addDaysKey(date, 1)).getTime()
    out.push({ date, minutes: focusMinutesInRange(sessions, start, end) })
  }
  return out
}

export function goalProgress(goal: Goal): number {
  if (goal.target <= 0) return 0
  return Math.min(1, Math.max(0, goal.current / goal.target))
}

export function isGoalOverdue(goal: Goal, today = dateKey()): boolean {
  return goal.deadline != null && goal.deadline < today && goalProgress(goal) < 1
}
