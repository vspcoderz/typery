import { useEffect, useMemo, useState } from 'react'
import {
  CalendarClock,
  Check,
  Database,
  FilePlus2,
  Flame,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Target,
  Timer,
  X,
} from '@/lib/icons'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CustomWidgetBody } from '@/components/CustomWidget'
import type { WorkspaceApi } from '@/hooks/useWorkspace'
import { dateKey, goalProgress, habitStreak } from '@/lib/productivity'
import type { CellValue, Page } from '@/lib/workspaceTypes'
import { cn } from '@/lib/utils'

interface DashboardPanelProps {
  workspace: WorkspaceApi
  navigate: (hash: string) => void
  onClose: () => void
}

function Section({
  title,
  icon,
  children,
}: {
  title: string
  icon: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="border-b border-border/60 px-4 py-3 last:border-b-0">
      <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
        {icon}
        {title}
      </h3>
      {children}
    </section>
  )
}

/**
 * Always-open quick-glance dashboard: sits beside the page/database you are
 * working in so tasks, habits, focus and goals are one click away.
 */
export function DashboardPanel({ workspace, navigate, onClose }: DashboardPanelProps) {
  const {
    pages,
    productivity,
    tasksDatabase,
    addRow,
    updateCell,
    toggleHabit,
    addFocusSession,
    upsertGoal,
    settings,
  } = workspace
  const today = dateKey()
  const tasksDb = tasksDatabase
  const statusProp = tasksDb?.schema.find((p) => p.type === 'status') ?? null
  const dueProp = tasksDb?.schema.find((p) => p.type === 'date') ?? null

  const taskRows = useMemo(
    () => (tasksDb ? pages.filter((p) => p.databaseId === tasksDb.id && !p.archived) : []),
    [pages, tasksDb],
  )
  const isDone = (p: Page) => statusProp != null && p.properties[statusProp.id] === 'Done'
  const dueOf = (p: Page): string =>
    dueProp && typeof p.properties[dueProp.id] === 'string'
      ? (p.properties[dueProp.id] as string)
      : ''

  const todayTasks = taskRows
    .filter((p) => !isDone(p) && dueOf(p) !== '' && dueOf(p) <= today)
    .sort((a, b) => dueOf(a).localeCompare(dueOf(b)) || a.title.localeCompare(b.title))
  const upNext = taskRows
    .filter((p) => !isDone(p) && dueOf(p) > today)
    .sort((a, b) => dueOf(a).localeCompare(dueOf(b)))
    .slice(0, 5)

  const [quickTitle, setQuickTitle] = useState('')

  const recentPages = [...pages]
    .filter((p) => !p.archived && !p.databaseId)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 5)

  const addQuickTask = (e: React.FormEvent) => {
    e.preventDefault()
    if (!tasksDb || !quickTitle.trim()) return
    const props: Record<string, CellValue> = { title: quickTitle.trim() }
    if (dueProp) props[dueProp.id] = today
    addRow(tasksDb.id, props)
    setQuickTitle('')
  }

  return (
    <aside
      data-testid="dashboard-panel"
      aria-label="Dashboard panel"
      className="hidden w-[340px] shrink-0 flex-col overflow-hidden rounded-lg bg-background shadow-sm ring-1 ring-border/50 lg:flex xl:w-[370px]"
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-border/60 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">Dashboard</p>
          <p className="truncate text-xs text-muted-foreground">
            {new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
            {' · '}{todayTasks.length} to do today
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Close dashboard panel" onClick={onClose}>
          <X />
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* Quick actions */}
        <div className="flex gap-1.5 border-b border-border/60 px-4 py-3">
          <Button
            size="sm"
            variant="outline"
            className="flex-1"
            onClick={() => {
              const p = workspace.createPage()
              navigate(`#/page/${p.id}`)
            }}
          >
            <FilePlus2 /> Page
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="flex-1"
            onClick={() => {
              if (tasksDb) {
                const row = addRow(tasksDb.id, dueProp ? { [dueProp.id]: today } : {})
                navigate(`#/page/${row.id}`)
              } else {
                navigate('#/dashboard')
              }
            }}
          >
            <Plus /> Task
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="flex-1"
            onClick={() => {
              const db = workspace.createDatabase()
              navigate(`#/db/${db.id}`)
            }}
          >
            <Database /> DB
          </Button>
        </div>

        {/* Today */}
        <Section title="Today" icon={<Check className="size-4" />}>
          {tasksDb ? (
            <>
              <form className="mb-2 flex gap-1.5" onSubmit={addQuickTask}>
                <Input
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder="Quick add task…"
                  aria-label="Quick add task (panel)"
                  className="h-8"
                />
                <Button type="submit" size="sm" className="shrink-0"><Plus /> Add</Button>
              </form>
              <ul className="space-y-0.5">
                {todayTasks.map((task) => {
                  const overdue = dueOf(task) < today
                  return (
                    <li key={task.id} className="flex items-center gap-2 rounded-md px-1.5 py-1.5 text-sm hover:bg-accent/60">
                      {statusProp && (
                        <input
                          type="checkbox"
                          aria-label={`Complete ${task.title || 'task'}`}
                          className="size-4 shrink-0 accent-primary"
                          onChange={() => updateCell(task.id, statusProp.id, 'Done')}
                        />
                      )}
                      <button
                        type="button"
                        data-context-kind="task"
                        data-context-id={task.id}
                        className="min-w-0 flex-1 truncate text-left hover:underline"
                        onClick={() => navigate(`#/page/${task.id}`)}
                      >
                        {task.icon} {task.title || 'Untitled'}
                      </button>
                      <span className={cn('shrink-0 text-[11px]', overdue ? 'font-semibold text-destructive' : 'text-muted-foreground')}>
                        {overdue ? 'overdue' : 'today'}
                      </span>
                    </li>
                  )
                })}
                {todayTasks.length === 0 && (
                  <li className="px-1.5 py-1 text-sm text-muted-foreground">All clear for today 🎉</li>
                )}
                {productivity.events
                  .filter((e) => e.date === today)
                  .map((event) => (
                    <li key={event.id}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-accent/60"
                        onClick={() => navigate('#/calendar')}
                        aria-label={`Event ${event.title} today`}
                      >
                        <span className="min-w-0 flex-1 truncate">🗓️ {event.title}</span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {event.time ?? 'all day'}
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">No tasks database yet.</p>
          )}
        </Section>

        {/* Focus */}
        <Section title="Focus" icon={<Timer className="size-4" />}>
          <PomodoroMini
            focusMinutes={settings.pomodoroMinutes}
            breakMinutes={settings.breakMinutes}
            onLog={(minutes, mode) =>
              addFocusSession({
                taskPageId: null,
                minutes,
                mode,
                startedAt: Date.now() - minutes * 60_000,
                endedAt: Date.now(),
              })
            }
          />
        </Section>

        {/* Habits today */}
        <Section title="Habits today" icon={<Flame className="size-4" />}>
          {productivity.habits.length === 0 ? (
            <p className="text-sm text-muted-foreground">No habits — add one on the Dashboard.</p>
          ) : (
            <ul className="space-y-0.5">
              {productivity.habits.map((habit) => {
                const checked = !!habit.logs[today]
                return (
                  <li key={habit.id} className="flex items-center gap-2 rounded-md px-1.5 py-1.5 text-sm hover:bg-accent/60">
                    <input
                      type="checkbox"
                      aria-label={`${habit.name} done today`}
                      className="size-4 shrink-0 accent-primary"
                      checked={checked}
                      onChange={() => toggleHabit(habit.id, today)}
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {habit.icon} {habit.name}
                    </span>
                    <span className="flex shrink-0 items-center gap-0.5 text-xs text-muted-foreground">
                      <Flame className="size-3.5" /> {habitStreak(habit, today)}d
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </Section>

        {/* Up next */}
        <Section title="Up next" icon={<CalendarClock className="size-4" />}>
          {upNext.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing scheduled ahead.</p>
          ) : (
            <ul className="space-y-0.5">
              {upNext.map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    data-context-kind="task"
                    data-context-id={task.id}
                    className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-accent/60"
                    onClick={() => navigate(`#/page/${task.id}`)}
                  >
                    <span className="min-w-0 flex-1 truncate">{task.icon} {task.title || 'Untitled'}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{dueOf(task).slice(5)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {/* Goals */}
        <Section title="Goals" icon={<Target className="size-4" />}>
          {productivity.goals.length === 0 ? (
            <p className="text-sm text-muted-foreground">No goals yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {productivity.goals.slice(0, 4).map((goal) => {
                const pct = Math.round(goalProgress(goal) * 100)
                return (
                  <li key={goal.id}>
                    <div className="flex items-center gap-2 text-sm">
                      <span className="min-w-0 flex-1 truncate font-medium">{goal.icon} {goal.title}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{goal.current}/{goal.target}</span>
                      <button
                        type="button"
                        aria-label={`Add progress to ${goal.title}`}
                        className="shrink-0 rounded border px-1.5 py-0.5 text-xs hover:bg-accent"
                        onClick={() => upsertGoal({ ...goal, current: goal.current + 1 })}
                      >
                        +1
                      </button>
                    </div>
                    <div
                      className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"
                      role="progressbar"
                      aria-valuenow={pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${goal.title} progress`}
                    >
                      <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Section>

        {/* Custom widgets (managed from the dashboard) */}
        {productivity.customWidgets.length > 0 && (
          <Section title="Widgets" icon={<Target className="size-4" />}>
            <div className="space-y-3">
              {productivity.widgetOrder
                .map((id) => productivity.customWidgets.find((w) => w.id === id))
                .filter((w): w is NonNullable<typeof w> => w != null)
                .map((widget) => (
                  <div key={widget.id}>
                    <p className="mb-1 truncate text-xs font-medium text-muted-foreground">
                      {widget.title}
                    </p>
                    <CustomWidgetBody widget={widget} maxHeight={200} />
                  </div>
                ))}
            </div>
          </Section>
        )}

        {/* Recent */}
        <Section title="Recent pages" icon={<FilePlus2 className="size-4" />}>
          <ul className="space-y-0.5">
            {recentPages.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  data-context-kind="page"
                  data-context-id={p.id}
                  className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-accent/60"
                  onClick={() => navigate(`#/page/${p.id}`)}
                >
                  <span>{p.icon}</span>
                  <span className="truncate">{p.title || 'Untitled'}</span>
                  {p.favorite && <span className="ml-auto text-xs">⭐</span>}
                </button>
              </li>
            ))}
            {recentPages.length === 0 && (
              <li className="text-sm text-muted-foreground">No pages yet.</li>
            )}
          </ul>
        </Section>
      </div>
    </aside>
  )
}

function PomodoroMini({
  focusMinutes,
  breakMinutes,
  onLog,
}: {
  focusMinutes: number
  breakMinutes: number
  onLog: (minutes: number, mode: 'focus' | 'break') => void
}) {
  const [mode, setMode] = useState<'focus' | 'break'>('focus')
  const planned = mode === 'focus' ? focusMinutes : breakMinutes
  const [remaining, setRemaining] = useState(planned * 60)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    setRemaining(planned * 60)
    setRunning(false)
  }, [planned])

  // biome-ignore lint/correctness/useExhaustiveDependencies: onLog identity intentionally excluded so ticks are not reset
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          setRunning(false)
          onLog(planned, mode)
          toast.success(mode === 'focus' ? 'Focus session complete 🎉' : 'Break over — back to it!')
          setMode((m) => (m === 'focus' ? 'break' : 'focus'))
          return 0
        }
        return r - 1
      })
    }, 1000)
    return () => clearInterval(t)
  }, [running, mode, planned])

  const elapsed = planned * 60 - remaining
  const pct = planned > 0 ? Math.round((elapsed / (planned * 60)) * 100) : 0
  const mm = String(Math.floor(remaining / 60)).padStart(2, '0')
  const ss = String(remaining % 60).padStart(2, '0')
  const reset = () => {
    setRunning(false)
    setRemaining(planned * 60)
  }

  return (
    <div className="flex items-center gap-3">
      <p className="text-2xl font-bold tabular-nums">{mm}:{ss}</p>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{mode === 'focus' ? `${planned}m focus` : `${planned}m break`}</p>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Panel pomodoro progress">
          <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          size="sm"
          onClick={() => {
            if (remaining <= 0) reset()
            setRunning((r) => !r)
          }}
        >
          {running ? <Pause /> : <Play />} {running ? 'Pause' : 'Start'}
        </Button>
        <Button size="icon-sm" variant="outline" aria-label="Reset panel timer" onClick={reset}>
          <RotateCcw />
        </Button>
      </div>
    </div>
  )
}
