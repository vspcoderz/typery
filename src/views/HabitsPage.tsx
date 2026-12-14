import { useState } from 'react'
import { Flame, Plus, Trash2 } from '@/lib/icons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { WorkspaceApi } from '@/hooks/useWorkspace'
import { addDaysKey, dateKey, habitCompletion, habitStreak } from '@/lib/productivity'
import { uid } from '@/lib/utils'
import { cn } from '@/lib/utils'

interface HabitsPageProps {
  workspace: WorkspaceApi
}

export function HabitsPage({ workspace }: HabitsPageProps) {
  const { productivity, upsertHabit, deleteHabit, toggleHabit } = workspace
  const today = dateKey()
  const [newName, setNewName] = useState('')
  const [newIcon, setNewIcon] = useState('✅')
  const [newTarget, setNewTarget] = useState(7)

  const addHabit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newName.trim()) return
    upsertHabit({
      id: uid(),
      name: newName.trim(),
      icon: newIcon.trim() || '✅',
      targetPerWeek: newTarget,
      logs: {},
      createdAt: Date.now(),
    })
    setNewName('')
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="w-full px-4 py-5 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight">Habits</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Small daily reps. Tap any day in the last 4 weeks to check in or undo.
        </p>

        <form
          onSubmit={addHabit}
          className="mt-5 flex max-w-xl flex-wrap items-center gap-2 rounded-xl border border-border/60 bg-card p-3 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_8px_24px_-12px_rgb(0_0_0/0.15)]"
        >
          <Input
            value={newIcon}
            onChange={(e) => setNewIcon(e.target.value)}
            aria-label="Habit icon (emoji)"
            className="w-16 text-center"
            maxLength={4}
          />
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New habit — e.g. Morning run"
            aria-label="New habit name"
            className="min-w-44 flex-1"
          />
          <select
            aria-label="Target per week"
            className="h-9 rounded-md border bg-transparent px-2 text-sm text-foreground outline-none focus-visible:border-ring"
            value={newTarget}
            onChange={(e) => setNewTarget(Number(e.target.value))}
          >
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <option key={d} value={d}>{d}× / week</option>
            ))}
          </select>
          <Button type="submit" size="sm" disabled={!newName.trim()}>
            <Plus /> Add habit
          </Button>
        </form>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {productivity.habits.map((habit) => {
            const streak = habitStreak(habit, today)
            const completion = Math.round(habitCompletion(habit, 28, today) * 100)
            return (
              <section
                key={habit.id}
                data-widget={habit.id}
                className="h-full overflow-y-auto rounded-xl border border-border/60 bg-card p-4 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_8px_24px_-12px_rgb(0_0_0/0.15)]"
              >
                <div className="flex items-center gap-2">
                  <Input
                    value={habit.icon}
                    aria-label={`${habit.name} icon`}
                    maxLength={4}
                    className="w-12 text-center"
                    onChange={(e) => upsertHabit({ ...habit, icon: e.target.value })}
                  />
                  <Input
                    value={habit.name}
                    aria-label="Habit name"
                    className="min-w-0 flex-1 font-medium"
                    onChange={(e) => upsertHabit({ ...habit, name: e.target.value })}
                  />
                  <button
                    type="button"
                    aria-label={`Delete habit ${habit.name}`}
                    title="Delete habit"
                    className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => deleteHabit(habit.id)}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Flame className="size-3.5" /> {streak} day streak
                  </span>
                  <span>{completion}% of last 28 days</span>
                  <label className="ml-auto flex items-center gap-1.5">
                    Target
                    <select
                      aria-label={`Target per week for ${habit.name}`}
                      className="h-7 rounded-md border bg-transparent px-1.5 text-xs text-foreground outline-none focus-visible:border-ring"
                      value={habit.targetPerWeek}
                      onChange={(e) =>
                        upsertHabit({ ...habit, targetPerWeek: Number(e.target.value) })
                      }
                    >
                      {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                        <option key={d} value={d}>{d}×/wk</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="mt-3">
                  <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={completion} aria-valuemin={0} aria-valuemax={100} aria-label={`${habit.name} completion`}>
                    <div className="h-full rounded-full bg-primary" style={{ width: `${completion}%` }} />
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-7 gap-1.5">
                  {Array.from({ length: 28 }, (_, i) => {
                    const key = addDaysKey(today, -(27 - i))
                    const done = !!habit.logs[key]
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-label={`${habit.name} on ${key}${done ? ' (done)' : ''}`}
                        aria-pressed={done}
                        title={key}
                        onClick={() => toggleHabit(habit.id, key)}
                        className={cn(
                          'flex aspect-square items-center justify-center rounded-md text-[10px] font-medium transition-colors',
                          done
                            ? 'bg-emerald-500 text-white'
                            : 'bg-muted/70 text-muted-foreground hover:bg-accent',
                          key === today && 'ring-2 ring-primary/60',
                        )}
                      >
                        {Number(key.slice(8))}
                      </button>
                    )
                  })}
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Weekday letters run oldest → newest, left to right. Today is outlined.
                </p>
              </section>
            )
          })}
        </div>

        {productivity.habits.length === 0 && (
          <p className="mt-6 max-w-md rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            No habits yet. Add your first one above — try “Morning workout” or “Read 10 pages”.
          </p>
        )}
      </div>
    </div>
  )
}
