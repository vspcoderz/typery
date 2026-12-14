import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import {
  Braces,
  CalendarDays,
  Chart,
  History,
  Check,
  ChevronDown,
  Code,
  Globe,
  Grip,
  Flame,
  Pause,
  PenLine,
  Play,
  Plus,
  RotateCcw,
  ImagePlus,
  Target,
  Timer,
  Trash2,
  X,
} from '@/lib/icons'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CustomWidgetBody, CustomWidgetDialog } from '@/components/CustomWidget'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { WorkspaceApi } from '@/hooks/useWorkspace'
import {
  dateKey,
  focusMinutesPerDay,
  goalProgress,
  habitCompletion,
  habitStreak,
  isGoalOverdue,
} from '@/lib/productivity'
import { ALL_WIDGETS, DEFAULT_WIDGET_SIZES, WIDGET_SIZES, widgetSizeClass, type CustomWidget, type CustomWidgetKind, type WidgetId, type WidgetSize } from '@/lib/workspaceTypes'
import { uid } from '@/lib/utils'
import { cn } from '@/lib/utils'

interface DashboardViewProps {
  workspace: WorkspaceApi
  navigate: (hash: string) => void
}

interface WidgetEditContextValue {
  editMode: boolean
  order: string[]
  sizes: Record<string, WidgetSize>
  setWidgetSize: (id: string, size: WidgetSize) => void
  hidden: Set<string>
  dragId: string | null
  dragOverId: string | null
  setDragId: (id: string | null) => void
  setDragOverId: (id: string | null) => void
  hideWidget: (id: string) => void
  showWidget: (id: string) => void
  dropWidget: (targetId: string | null) => void
}

const WidgetEditContext = createContext<WidgetEditContextValue>({
  editMode: false,
  order: [],
  sizes: {},
  setWidgetSize: () => {},
  hidden: new Set(),
  dragId: null,
  dragOverId: null,
  setDragId: () => {},
  setDragOverId: () => {},
  hideWidget: () => {},
  showWidget: () => {},
  dropWidget: () => {},
})

const SIZE_LABELS: Record<WidgetSize, string> = {
  '1:1': 'Compact',
  '2:1': 'Wide',
  '1:2': 'Tall',
  '2:2': 'Large',
}

function WidgetSizeMenu({ widgetId, label }: { widgetId: string; label: string }) {
  const ctx = useContext(WidgetEditContext)
  const current: WidgetSize =
    ctx.sizes[widgetId] ??
    (DEFAULT_WIDGET_SIZES as Record<string, WidgetSize>)[widgetId] ??
    '2:1'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`Resize ${label} widget`}
          title="Resize widget"
          className="h-6 gap-0.5 px-1.5 text-[11px] font-semibold tabular-nums text-muted-foreground"
        >
          {current}
          <ChevronDown className="size-3" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {WIDGET_SIZES.map((size) => {
          const [cols, rows] = size.split(':').map(Number)
          return (
            <DropdownMenuItem
              key={size}
              onSelect={() => ctx.setWidgetSize(widgetId, size)}
              className="gap-3"
            >
              <span
                aria-hidden
                className="shrink-0 rounded-[3px] border border-current opacity-70"
                style={{ width: (cols ?? 1) * 9, height: (rows ?? 1) * 9 }}
              />
              <span className="flex-1">
                {size} <span className="text-muted-foreground">{SIZE_LABELS[size]}</span>
              </span>
              {current === size && <Check className="size-4" />}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function sizeOf(ctx: WidgetEditContextValue, id: string): WidgetSize {
  return (
    ctx.sizes[id] ??
    (DEFAULT_WIDGET_SIZES as Record<string, WidgetSize>)[id] ??
    '2:1'
  )
}

function useWidgetSize(id: string): WidgetSize {
  const ctx = useContext(WidgetEditContext)
  return sizeOf(ctx, id)
}

function DragHandle({ widgetId, label }: { widgetId: string; label: string }) {
  const ctx = useContext(WidgetEditContext)
  return (
    <button
      type="button"
      draggable
      aria-label={`Drag ${label} widget`}
      title="Drag to reorder"
      className="cursor-grab rounded p-1 text-muted-foreground hover:bg-accent active:cursor-grabbing"
      onDragStart={(e) => {
        ctx.setDragId(widgetId)
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', widgetId)
      }}
      onDragEnd={() => {
        ctx.setDragId(null)
        ctx.setDragOverId(null)
      }}
    >
      <Grip className="size-4" />
    </button>
  )
}

function IconBtn({
  label,
  title,
  onClick,
  children,
}: {
  label: string
  title: string
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={title}
      onClick={onClick}
      className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
    >
      {children}
    </button>
  )
}

function orderStyle(order: string[], id: string): React.CSSProperties | undefined {
  const i = order.indexOf(id)
  return i >= 0 ? { order: i } : undefined
}

function Card({
  title,
  widgetId,
  visible,
  children,
}: {
  title: string
  widgetId: WidgetId
  visible: boolean
  children: React.ReactNode
}) {
  const ctx = useContext(WidgetEditContext)
  if (!visible) return null
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: HTML5 drag-and-drop reorder target in edit mode
    <section
      data-widget={widgetId}
      data-size={sizeOf(ctx, widgetId)}
      data-context-kind="widget"
      data-context-id={widgetId}
      style={orderStyle(ctx.order, widgetId)}
      onDragOver={ctx.editMode ? (e) => e.preventDefault() : undefined}
      onDragEnter={
        ctx.editMode
          ? () => {
              if (ctx.dragId && ctx.dragId !== widgetId) ctx.setDragOverId(widgetId)
            }
          : undefined
      }
      onDrop={
        ctx.editMode
          ? (e) => {
              e.preventDefault()
              ctx.dropWidget(widgetId)
            }
          : undefined
      }
      className={cn(
        'h-full overflow-y-auto rounded-xl border bg-card p-4 transition-[opacity,box-shadow,transform] duration-150',
        widgetSizeClass(sizeOf(ctx, widgetId)),
        ctx.dragId === widgetId
          ? 'border-primary/40 opacity-40'
          : 'border-border/60 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_8px_24px_-12px_rgb(0_0_0/0.15)]',
        ctx.dragOverId === widgetId &&
          'shadow-[0_0_0_2px_var(--primary),0_10px_28px_-10px_rgb(0_0_0/0.25)]',
      )}
    >
      <h2 className="mb-3 flex items-center gap-1 text-sm font-semibold tracking-tight">
        {ctx.editMode && <DragHandle widgetId={widgetId} label={title} />}
        <span className="flex-1">{title}</span>
        {ctx.editMode && <WidgetSizeMenu widgetId={widgetId} label={title} />}
        {ctx.editMode && (
          <IconBtn label={`Hide ${title} widget`} title="Hide widget" onClick={() => ctx.hideWidget(widgetId)}>
            <X className="size-4" />
          </IconBtn>
        )}
      </h2>
      {children}
    </section>
  )
}

export function DashboardView({ workspace, navigate }: DashboardViewProps) {
  const { pages, productivity, tasksDatabase, addRow, updateCell, toggleHabit, upsertHabit, deleteHabit, addFocusSession, upsertGoal, deleteGoal, setWidgets, setWidgetOrder, setWidgetSize, upsertCustomWidget, deleteCustomWidget, settings, setSettings } =
    workspace
  const today = dateKey()
  const visible = (id: WidgetId) => productivity.widgets.includes(id)

  const tasksDb = tasksDatabase
  const statusProp = tasksDb?.schema.find((p) => p.type === 'status') ?? null
  const dueProp = tasksDb?.schema.find((p) => p.type === 'date') ?? null
  const taskRows = useMemo(
    () =>
      tasksDb
        ? pages.filter((p) => p.databaseId === tasksDb.id && !p.archived)
        : [],
    [pages, tasksDb],
  )
  const isDone = (p: (typeof taskRows)[number]) =>
    !statusProp || p.properties[statusProp.id] !== 'Done'
  const dueToday = taskRows.filter(
    (p) => dueProp && p.properties[dueProp.id] === today && isDone(p),
  )
  const overdue = taskRows.filter(
    (p) =>
      dueProp &&
      typeof p.properties[dueProp.id] === 'string' &&
      (p.properties[dueProp.id] as string) < today &&
      isDone(p),
  )
  const doneThisWeek = taskRows.filter(
    (p) => p.completedAt && p.completedAt >= Date.now() - 7 * 86_400_000,
  ).length

  const todaySize = useWidgetSize('today')
  const calendarSize = useWidgetSize('calendar')
  const habitsSize = useWidgetSize('habits')
  const analyticsSize = useWidgetSize('analytics')
  const goalsSize = useWidgetSize('goals')
  const recentSize = useWidgetSize('recent')

  const [quickTitle, setQuickTitle] = useState('')
  const [habitName, setHabitName] = useState('')
  const [goalTitle, setGoalTitle] = useState('')
  const [goalTarget, setGoalTarget] = useState('10')

  const focusDays = focusMinutesPerDay(productivity.focusSessions, 7, today)
  const maxFocus = Math.max(1, ...focusDays.map((d) => d.minutes))
  const focus7d = focusDays.reduce((s, d) => s + d.minutes, 0)

  const [editMode, setEditMode] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [dragOverId, setDragOverId] = useState<string | null>(null)
  const toggleEditMode = () => {
    const next = !editMode
    setEditMode(next)
    setDrawerOpen(false)
  }
  const toggleDrawer = () => setDrawerOpen((v) => !v)
  const drawerCards = drawerOpen ? productivity.widgetOrder : ['today', 'habits']
  const [dragId, setDragId] = useState<string | null>(null)
  const [customDialog, setCustomDialog] = useState<{
    kind: CustomWidgetKind
    editing: CustomWidget | null
    nonce: number
  } | null>(null)

  const hideWidget = (id: string) =>
    setWidgets(productivity.widgets.filter((w) => w !== id))
  const showWidget = (id: string) =>
    setWidgets(ALL_WIDGETS.filter((w) => productivity.widgets.includes(w) || w === id))
  const dropWidget = (targetId: string | null) => {
    const id = dragId
    setDragId(null)
    setDragOverId(null)
    if (!id || id === targetId) return
    const order = [...productivity.widgetOrder]
    const from = order.indexOf(id)
    if (from < 0) return
    order.splice(from, 1)
    const to = targetId ? order.indexOf(targetId) : -1
    order.splice(to < 0 ? order.length : to, 0, id)
    setWidgetOrder(order)
  }

  const openCustomDialog = (kind: CustomWidgetKind, editing: CustomWidget | null = null) =>
    setCustomDialog({ kind, editing, nonce: Date.now() })

  // biome-ignore lint/correctness/useExhaustiveDependencies: openCustomDialog re-created per render is fine for this listener
  useEffect(() => {
    const handler = (e: Event) => {
      const id = (e as CustomEvent<string>).detail
      const widget = productivity.customWidgets.find((w) => w.id === id)
      if (widget) openCustomDialog(widget.kind, widget)
    }
    window.addEventListener('typery:edit-widget', handler)
    return () => window.removeEventListener('typery:edit-widget', handler)
  }, [productivity.customWidgets])

  const saveCustomWidget = (values: {
    title: string
    kind: CustomWidgetKind
    content: string
    height: number
  }) => {
    if (!customDialog) return
    const saved = upsertCustomWidget({ id: customDialog.editing?.id, ...values })
    if (!customDialog.editing) {
      setWidgetOrder([...productivity.widgetOrder.filter((x) => x !== saved.id), saved.id])
    }
    setCustomDialog(null)
    toast.success(customDialog.editing ? 'Widget updated' : 'Widget added')
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="w-full px-4 py-5 sm:px-6">
        <div className="flex items-center justify-end">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-pressed={editMode}
            aria-label="Edit widgets"
            title={editMode ? 'Done editing widgets' : 'Edit widgets'}
            onClick={toggleEditMode}
          >
            <PenLine />
          </Button>
        </div>

        {editMode && (
          <p className="mt-3 text-sm text-muted-foreground">
            Drag the grip to reorder widgets. × hides a built-in widget, trash deletes a custom
            widget, pencil edits it. Everything saves automatically.
          </p>
        )}

        <WidgetEditContext.Provider
          value={{
            editMode,
            order: productivity.widgetOrder,
            sizes: productivity.widgetSizes,
            setWidgetSize,
            dragId,
            dragOverId,
            setDragOverId,
            hidden: new Set(ALL_WIDGETS.filter((id) => !visible(id))),
            setDragId,
            hideWidget,
            showWidget,
            dropWidget,
          }}
        >
        {/* biome-ignore lint/a11y/noStaticElementInteractions: HTML5 drop zone for widget drag-and-drop */}
        <div
          onDragOver={editMode ? (e) => e.preventDefault() : undefined}
          onDrop={
            editMode
              ? (e) => {
                  e.preventDefault()
                  // Dropped on empty grid space: move to the end.
                  if (!(e.target as HTMLElement).closest('[data-widget]')) dropWidget(null)
                }
              : undefined
          }
          className="mt-5 grid min-h-24 grid-cols-1 gap-4 [grid-auto-flow:dense] [grid-auto-rows:230px] max-sm:[grid-auto-rows:auto] sm:grid-cols-2 lg:grid-cols-4"
        >
          <Card title="Today" widgetId="today" visible={visible('today')}>
            {tasksDb ? (
              <>
                {todaySize !== '1:1' && (
                  <form
                    className="mb-3 flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (!quickTitle.trim()) return
                      const props: Record<string, unknown> = { title: quickTitle.trim() }
                      if (dueProp) props[dueProp.id] = today
                      addRow(tasksDb.id, props as never)
                      setQuickTitle('')
                    }}
                  >
                    <Input
                      value={quickTitle}
                      onChange={(e) => setQuickTitle(e.target.value)}
                      placeholder="Quick add task…"
                      aria-label="Quick add task"
                    />
                    <Button type="submit" size="sm"><Plus /> Add</Button>
                  </form>
                )}
                <ul className="space-y-1">
                  {([...overdue, ...dueToday]).slice(0, todaySize === '1:1' ? 3 : undefined).map((task) => (
                    <li key={task.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent/60">
                      {statusProp && (
                        <input
                          type="checkbox"
                          aria-label={`Complete ${task.title || 'task'}`}
                          className="size-4 accent-primary"
                          onChange={() => updateCell(task.id, statusProp.id, 'Done')}
                        />
                      )}
                      <button type="button" className="min-w-0 flex-1 truncate text-left hover:underline" onClick={() => navigate(`#/page/${task.id}`)}>
                        {task.icon} {task.title || 'Untitled'}
                      </button>
                      {dueProp && (
                        <span className={cn('shrink-0 text-xs', overdue.includes(task) ? 'font-semibold text-destructive' : 'text-muted-foreground')}>
                          {String(task.properties[dueProp.id] ?? '')}
                        </span>
                      )}
                    </li>
                  ))}
                  {overdue.length + dueToday.length === 0 && (
                    <li className="px-2 py-3 text-sm text-muted-foreground">Nothing due. Enjoy the clear day 🎉</li>
                  )}
                </ul>
                <Button variant="link" size="sm" className="mt-1 px-1" onClick={() => navigate(`#/db/${tasksDb.id}`)}>
                  Open Tasks database →
                </Button>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">No tasks database yet.</p>
            )}
          </Card>

          <Card title="Calendar" widgetId="calendar" visible={visible('calendar')}>
            <MiniCalendar
              tasks={[
                ...taskRows,
                ...productivity.events.map((e) => ({
                  id: `event:${e.id}`,
                  title: e.title,
                  icon: '🗓️',
                  properties: dueProp ? { [dueProp.id]: e.date } : {},
                })),
              ]}
              duePropId={dueProp?.id ?? null}
              size={calendarSize}
              onOpenDay={() => navigate('#/calendar')}
            />
          </Card>

          <Card title="Habits" widgetId="habits" visible={visible('habits')}>
            <ul className="space-y-2">
              {productivity.habits.slice(0, habitsSize === '1:1' ? 3 : undefined).map((habit) => {
                const streak = habitStreak(habit, today)
                const completion = Math.round(habitCompletion(habit, 28, today) * 100)
                const checked = !!habit.logs[today]
                return (
                  <li key={habit.id} className="flex items-center gap-2 rounded-md border px-2.5 py-2">
                    <button
                      type="button"
                      aria-label={`${checked ? 'Uncheck' : 'Check'} habit ${habit.name} today`}
                      aria-pressed={checked}
                      onClick={() => toggleHabit(habit.id, today)}
                      className={cn(
                        'flex size-7 shrink-0 items-center justify-center rounded-full border',
                        checked ? 'bg-emerald-500 text-white border-transparent' : 'hover:bg-accent',
                      )}
                    >
                      <Check className="size-4" />
                    </button>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{habit.icon} {habit.name}</span>
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="flex items-center gap-0.5"><Flame className="size-3.5" /> {streak}d streak</span>
                        <span>{completion}% (28d)</span>
                        <span>target {habit.targetPerWeek}/wk</span>
                      </span>
                    </span>
                    {habitsSize !== '1:1' && habitsSize !== '1:2' && (
                    <span className="flex gap-0.5" aria-hidden>
                      {Array.from({ length: 14 }, (_, i) => {
                        const d = new Date(Date.now() - (13 - i) * 86_400_000)
                        const key = dateKey(d)
                        return (
                          <span
                            key={key}
                            className={cn('size-2.5 rounded-[3px]', habit.logs[key] ? 'bg-emerald-500' : 'bg-muted')}
                          />
                        )
                      })}
                    </span>
                    )}
                    <button
                      type="button"
                      aria-label={`Delete habit ${habit.name}`}
                      className="rounded p-1 text-muted-foreground opacity-60 hover:text-destructive hover:opacity-100"
                      onClick={() => deleteHabit(habit.id)}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                )
              })}
              {productivity.habits.length === 0 && (
                <li className="py-2 text-sm text-muted-foreground">No habits yet — add your first below.</li>
              )}
            </ul>
            {(habitsSize === '2:1' || habitsSize === '2:2') && (
            <form
              className="mt-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (!habitName.trim()) return
                upsertHabit({
                  id: uid(),
                  name: habitName.trim(),
                  icon: '✅',
                  targetPerWeek: 7,
                  logs: {},
                  createdAt: Date.now(),
                })
                setHabitName('')
              }}
            >
              <Input value={habitName} onChange={(e) => setHabitName(e.target.value)} placeholder="New habit…" aria-label="New habit name" />
              <Button type="submit" size="sm" variant="outline"><Plus /> Habit</Button>
            </form>
            )}
          </Card>

          <PomodoroCard
            visible={visible('pomodoro')}
            tasks={taskRows}
            focusMinutes={settings.pomodoroMinutes}
            breakMinutes={settings.breakMinutes}
            onSettings={(s) => setSettings({ ...settings, ...s })}
            onLog={(minutes, mode, taskPageId) =>
              addFocusSession({ taskPageId, minutes, mode, startedAt: Date.now() - minutes * 60_000, endedAt: Date.now() })
            }
            onOpenTask={(id) => navigate(`#/page/${id}`)}
          />

          <Card title="Goals" widgetId="goals" visible={visible('goals')}>
            <ul className="space-y-3">
              {productivity.goals.slice(0, goalsSize === '1:1' ? 2 : undefined).map((goal) => {
                const pct = Math.round(goalProgress(goal) * 100)
                return (
                  <li key={goal.id}>
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-medium">{goal.icon} {goal.title}</span>
                      {isGoalOverdue(goal, today) && (
                        <span className="rounded bg-destructive/15 px-1.5 py-0.5 text-[11px] font-medium text-destructive">Overdue</span>
                      )}
                      <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                        {goal.current}/{goal.target} {goal.unit}
                      </span>
                      <button
                        type="button"
                        aria-label={`Add progress to ${goal.title}`}
                        className="rounded border px-1.5 py-0.5 text-xs hover:bg-accent"
                        onClick={() => upsertGoal({ ...goal, current: goal.current + 1 })}
                      >
                        +1
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete goal ${goal.title}`}
                        className="rounded p-1 text-muted-foreground hover:text-destructive"
                        onClick={() => deleteGoal(goal.id)}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${goal.title} progress`}>
                      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {pct}%{goal.deadline ? ` · by ${goal.deadline}` : ''}
                    </p>
                  </li>
                )
              })}
              {productivity.goals.length === 0 && (
                <li className="text-sm text-muted-foreground">No goals yet.</li>
              )}
            </ul>
            {(goalsSize === '2:1' || goalsSize === '2:2') && (
            <form
              className="mt-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (!goalTitle.trim()) return
                const target = Math.max(1, Number(goalTarget) || 10)
                upsertGoal({
                  id: uid(),
                  title: goalTitle.trim(),
                  icon: '🎯',
                  target,
                  current: 0,
                  unit: '',
                  deadline: null,
                  createdAt: Date.now(),
                })
                setGoalTitle('')
              }}
            >
              <Input value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} placeholder="New goal…" aria-label="New goal title" className="flex-1" />
              <Input value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} type="number" min={1} aria-label="Goal target" className="w-20" />
              <Button type="submit" size="sm" variant="outline"><Target className="size-4" /> Goal</Button>
            </form>
            )}
          </Card>

          <Card title="Analytics — last 7 days" widgetId="analytics" visible={visible('analytics')}>
            {analyticsSize !== '1:1' &&
              (analyticsSize === '1:2' ? (
                <div className="space-y-1.5" role="img" aria-label={`Focus minutes last 7 days: ${focus7d}`}>
                  {focusDays.map((d) => (
                    <div key={d.date} className="flex items-center gap-2 text-[11px]">
                      <span className="w-7 shrink-0 text-muted-foreground">
                        {new Date(`${d.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short' })}
                      </span>
                      <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary/80"
                          style={{ width: `${Math.max(3, (d.minutes / maxFocus) * 100)}%` }}
                        />
                      </div>
                      <span className="w-8 shrink-0 text-right text-muted-foreground tabular-nums">{d.minutes}m</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-end gap-2" role="img" aria-label={`Focus minutes last 7 days: ${focus7d}`}>
                  {focusDays.map((d) => (
                    <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
                      <span className="text-[11px] text-muted-foreground">{d.minutes}m</span>
                      <div
                        className="w-full rounded-t bg-primary/80"
                        style={{ height: `${Math.max(4, (d.minutes / maxFocus) * 72)}px` }}
                      />
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(`${d.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'narrow' })}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            <div className={cn('mt-3 grid gap-2 text-center', analyticsSize === '1:2' ? 'grid-cols-1' : 'grid-cols-3')}>
              <div className="rounded-lg bg-muted/50 px-2 py-2">
                <p className="text-lg font-bold">{doneThisWeek}</p>
                <p className="text-xs text-muted-foreground">tasks done</p>
              </div>
              <div className="rounded-lg bg-muted/50 px-2 py-2">
                <p className="text-lg font-bold">{focus7d}m</p>
                <p className="text-xs text-muted-foreground">focus (7d)</p>
              </div>
              <div className="rounded-lg bg-muted/50 px-2 py-2">
                <p className="text-lg font-bold">
                  {productivity.habits.length
                    ? Math.round(
                        (productivity.habits.reduce((s, h) => s + habitCompletion(h, 28, today), 0) /
                          productivity.habits.length) * 100,
                      )
                    : 0}%
                </p>
                <p className="text-xs text-muted-foreground">habit adherence</p>
              </div>
            </div>
          </Card>

          <Card title="Recent & favorites" widgetId="recent" visible={visible('recent')}>
            <ul className="space-y-1">
              {[...pages]
                .filter((p) => !p.archived && !p.databaseId)
                .sort((a, b) => b.updatedAt - a.updatedAt)
                .slice(0, recentSize === '1:1' ? 3 : 6)
                .map((p) => (
                  <li key={p.id}>
                    <button type="button" className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent/60" onClick={() => navigate(`#/page/${p.id}`)}>
                      <span>{p.icon}</span>
                      <span className="truncate">{p.title || 'Untitled'}</span>
                      {p.favorite && <span className="ml-auto text-xs">⭐</span>}
                    </button>
                  </li>
                ))}
              {pages.filter((p) => !p.archived && !p.databaseId).length === 0 && (
                <li className="text-sm text-muted-foreground">No pages yet.</li>
              )}
            </ul>
          </Card>

          {productivity.customWidgets.map((widget) => (
            // biome-ignore lint/a11y/noStaticElementInteractions: HTML5 drag-and-drop reorder target in edit mode
            <section
              key={widget.id}
              data-widget={widget.id}
              data-context-kind="widget"
              data-context-id={widget.id}
              style={orderStyle(productivity.widgetOrder, widget.id)}
              onDragOver={editMode ? (e) => e.preventDefault() : undefined}
              onDragEnter={
                editMode
                  ? () => {
                      if (dragId && dragId !== widget.id) setDragOverId(widget.id)
                    }
                  : undefined
              }
              onDrop={
                editMode
                  ? (e) => {
                      e.preventDefault()
                      dropWidget(widget.id)
                    }
                  : undefined
              }
              className={cn(
                'h-full overflow-y-auto rounded-xl border bg-card p-4 transition-[opacity,box-shadow] duration-150',
                widgetSizeClass(productivity.widgetSizes[widget.id] ?? '2:1'),
                dragId === widget.id
                  ? 'border-primary/40 opacity-40'
                  : 'border-border/60 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_8px_24px_-12px_rgb(0_0_0/0.15)]',
                dragOverId === widget.id &&
                  'shadow-[0_0_0_2px_var(--primary),0_10px_28px_-10px_rgb(0_0_0/0.25)]',
              )}
            >
              <h2 className="mb-3 flex items-center gap-1 text-sm font-semibold tracking-tight">
                {editMode && <DragHandle widgetId={widget.id} label={widget.title} />}
                <span className="min-w-0 flex-1 truncate">{widget.title}</span>
                {editMode && <WidgetSizeMenu widgetId={widget.id} label={widget.title} />}
                {editMode && (
                  <>
                    <IconBtn
                      label={`Edit widget ${widget.title}`}
                      title="Edit widget"
                      onClick={() => openCustomDialog(widget.kind, widget)}
                    >
                      <PenLine className="size-4" />
                    </IconBtn>
                    <IconBtn
                      label={`Delete widget ${widget.title}`}
                      title="Delete widget"
                      onClick={() => {
                        deleteCustomWidget(widget.id)
                        setWidgetOrder(productivity.widgetOrder.filter((x) => x !== widget.id))
                        toast.success('Widget deleted')
                      }}
                    >
                      <Trash2 className="size-4" />
                    </IconBtn>
                  </>
                )}
              </h2>
              <CustomWidgetBody widget={widget} />
            </section>
          ))}
        </div>
        </WidgetEditContext.Provider>

        {!editMode && productivity.widgets.length === 0 && productivity.customWidgets.length === 0 && (
          <div
            data-testid="no-widgets"
            className="mt-5 flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-card/60 px-4 py-12 text-center"
          >
            <Grip className="size-8 text-muted-foreground opacity-50" />
            <p className="text-base font-semibold">No widgets</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Your dashboard is empty. Bring widgets back, or add your own image, HTML,
              JavaScript or web page embeds from the widgets drawer below.
            </p>
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              <Button size="sm" onClick={() => setWidgets([...ALL_WIDGETS])}>
                Show all widgets
              </Button>
              <Button size="sm" variant="outline" onClick={toggleDrawer}>
                Open widgets drawer
              </Button>
            </div>
          </div>
        )}

        <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarDays className="size-3.5" />
          Tasks come from your Tasks database — open a database’s Calendar view or the full calendar to plan by date.
        </p>
      </div>

      {/* Widgets drawer: half width, collapsed shows the essentials, expanded shows everything */}
      {editMode && (
        <div className="sticky bottom-0 z-20 mt-6 flex w-full justify-center">
          <div className="w-1/2 min-w-[340px] max-w-2xl">
            <button
              type="button"
              aria-expanded={drawerOpen}
              aria-label="Toggle widgets drawer"
              onClick={toggleDrawer}
              className="flex w-full items-center justify-center gap-1.5 rounded-t-xl bg-card py-1.5 text-sm font-medium text-foreground shadow-[0_-2px_12px_rgb(0_0_0/0.08)] ring-1 ring-border/60 hover:bg-accent"
            >
              <Grip className="size-4 text-muted-foreground" />
              Widgets
              <ChevronDown className={cn('size-4 transition-transform', drawerOpen && 'rotate-180')} />
            </button>

            <div className="bg-card px-3 pt-2 pb-3 shadow-lg ring-1 ring-border/60">
              <div className="flex flex-wrap items-center gap-1.5">
                <Button variant="outline" size="sm" onClick={() => openCustomDialog('image')}>
                  <ImagePlus /> Image
                </Button>
                <Button variant="outline" size="sm" onClick={() => openCustomDialog('html')}>
                  <Code /> HTML embed
                </Button>
                <Button variant="outline" size="sm" onClick={() => openCustomDialog('js')}>
                  <Braces /> JavaScript embed
                </Button>
                <Button variant="outline" size="sm" onClick={() => openCustomDialog('url')}>
                  <Globe /> Web page
                </Button>
                {ALL_WIDGETS.filter((id) => !visible(id) && !drawerCards.includes(id)).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => showWidget(id)}
                    className="rounded-full border px-2.5 py-1 text-xs font-medium capitalize hover:bg-accent"
                    aria-label={`Show ${id} widget`}
                  >
                    + {id}
                  </button>
                ))}
              </div>

              <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {(drawerOpen ? productivity.widgetOrder : ['today', 'habits']).map((id) => {
                  const custom = productivity.customWidgets.find((w) => w.id === id)
                  const label = custom?.title ?? id
                  const size =
                    productivity.widgetSizes[id] ??
                    (DEFAULT_WIDGET_SIZES as Record<string, WidgetSize>)[id] ??
                    '2:1'
                  const BuiltinIcon =
                    id === 'today' ? Check
                    : id === 'calendar' ? CalendarDays
                    : id === 'habits' ? Flame
                    : id === 'pomodoro' ? Timer
                    : id === 'goals' ? Target
                    : id === 'analytics' ? Chart
                    : History
                  return (
                    <button
                      key={id}
                      type="button"
                      draggable
                      aria-label={`Drag widget ${label}`}
                      title={`${label} · ${size} — drag to reorder, click to scroll to it`}
                      className={cn(
                        'w-40 shrink-0 cursor-grab rounded-xl border-transparent p-2 text-left transition-all hover:bg-accent active:cursor-grabbing',
                        dragId === id && 'scale-95 opacity-40',
                      )}
                      onDragStart={(e) => {
                        setDragId(id)
                        e.dataTransfer.effectAllowed = 'move'
                        e.dataTransfer.setData('text/plain', id)
                      }}
                      onDragEnd={() => {
                        setDragId(null)
                        setDragOverId(null)
                      }}
                      onClick={() =>
                        document
                          .querySelector(`[data-widget="${CSS.escape(id)}"]`)
                          ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                      }
                    >
                      <span className="mb-1.5 flex items-center gap-1.5">
                        <Grip className="size-3.5 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate text-xs font-medium capitalize">{label}</span>
                        <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">{size}</span>
                      </span>
                      <span className="pointer-events-none block h-16 overflow-hidden rounded-md bg-background/70">
                        {custom ? (
                          <CustomWidgetBody widget={custom} maxHeight={64} />
                        ) : (
                          <span className="flex h-full flex-col items-center justify-center gap-1 text-muted-foreground">
                            <BuiltinIcon className="size-5" />
                            <span className="text-[11px] font-medium capitalize">{label}</span>
                          </span>
                        )}
                      </span>
                    </button>
                  )
                })}
                {!drawerOpen && (
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(true)}
                    className="flex w-40 shrink-0 items-center justify-center rounded-xl border border-dashed text-xs font-medium text-muted-foreground hover:bg-accent"
                    aria-label="Show all widgets"
                  >
                    Show all
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {customDialog && (
        <CustomWidgetDialog
          key={customDialog.nonce}
          open
          onOpenChange={(o) => {
            if (!o) setCustomDialog(null)
          }}
          kind={customDialog.kind}
          initial={customDialog.editing}
          onSave={saveCustomWidget}
        />
      )}
    </div>
  )
}

function MiniCalendar({
  tasks,
  duePropId,
  size,
  onOpenDay,
}: {
  tasks: { id: string; title: string; icon: string; properties: Record<string, import('@/lib/workspaceTypes').CellValue> }[]
  duePropId: string | null
  size: WidgetSize
  onOpenDay: () => void
}) {
  const compact = size === '1:1'
  const detailed = size === '2:2' || size === '1:2'
  const titlesFor = (day: string) =>
    duePropId
      ? tasks
          .filter((t) => t.properties[duePropId] === day)
          .map((t) => t.title || 'Untitled')
      : []
  const now = new Date()
  const [month, setMonth] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const first = new Date(month.y, month.m, 1)
  const offset = (first.getDay() + 6) % 7
  const start = new Date(month.y, month.m, 1 - offset)
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
    return { day: dateKey(d), inMonth: d.getMonth() === month.m }
  })
  const countFor = (day: string) =>
    duePropId ? tasks.filter((t) => t.properties[duePropId] === day).length : 0
  const shift = (d: number) => {
    const nd = new Date(month.y, month.m + d, 1)
    setMonth({ y: nd.getFullYear(), m: nd.getMonth() })
  }
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" aria-label="Previous month" className="rounded border px-2 py-0.5 text-sm hover:bg-accent" onClick={() => shift(-1)}>‹</button>
        <span className="text-sm font-medium">
          {first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
        </span>
        <button type="button" aria-label="Next month" className="rounded border px-2 py-0.5 text-sm hover:bg-accent" onClick={() => shift(1)}>›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {!compact &&
          ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <div key={d} className="py-0.5 text-[11px] text-muted-foreground">{d}</div>
          ))}
        {cells.map(({ day, inMonth }) => (
          <button
            key={day}
            type="button"
            onClick={onOpenDay}
            title={tasks.filter((t) => duePropId && t.properties[duePropId] === day).map((t) => t.title || 'Untitled').join(', ')}
            className={cn(
              'rounded-md text-xs hover:bg-accent',
              compact ? 'py-1' : 'py-1.5',
              detailed && 'min-h-14 px-1 py-1 text-left align-top',
              !inMonth && 'opacity-35',
              day === dateKey() && 'font-bold text-primary ring-1 ring-primary/50',
            )}
          >
            {Number(day.slice(8))}
            {countFor(day) > 0 && !detailed && (
              <span className="mx-auto mt-0.5 block size-1.5 rounded-full bg-primary" />
            )}
            {detailed &&
              titlesFor(day)
                .slice(0, 2)
                .map((title) => (
                  <span key={title} className="mt-0.5 block truncate rounded bg-primary/15 px-0.5 text-[10px] font-normal text-foreground">
                    {title}
                  </span>
                ))}
            {detailed && countFor(day) > 2 && (
              <span className="block text-[10px] font-normal text-muted-foreground">+{countFor(day) - 2}</span>
            )}
            <span className="sr-only">{countFor(day)} tasks</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function PomodoroCard({
  visible,
  tasks,
  focusMinutes,
  breakMinutes,
  onSettings,
  onLog,
  onOpenTask,
}: {
  visible: boolean
  tasks: { id: string; title: string; icon: string }[]
  focusMinutes: number
  breakMinutes: number
  onSettings: (s: { pomodoroMinutes?: number; breakMinutes?: number }) => void
  onLog: (minutes: number, mode: 'focus' | 'break', taskPageId: string | null) => void
  onOpenTask: (id: string) => void
}) {
  const size = useWidgetSize('pomodoro')
  const [mode, setMode] = useState<'focus' | 'break'>('focus')
  const planned = mode === 'focus' ? focusMinutes : breakMinutes
  const [remaining, setRemaining] = useState(planned * 60)
  const [running, setRunning] = useState(false)
  const [taskId, setTaskId] = useState('')
  const editCtx = useContext(WidgetEditContext)

  useEffect(() => {
    setRemaining(planned * 60)
    setRunning(false)
  }, [planned])

  // biome-ignore lint/correctness/useExhaustiveDependencies: onLog identity intentionally excluded to avoid resetting the ticking interval
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          setRunning(false)
          onLog(planned, mode, taskId || null)
          toast.success(mode === 'focus' ? 'Focus session complete 🎉' : 'Break over — back to it!')
          setMode((m) => (m === 'focus' ? 'break' : 'focus'))
          return 0
        }
        return r - 1
      })
    }, 1000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, mode, planned, taskId])

  if (!visible) return null
  const elapsed = planned * 60 - remaining
  const pct = planned > 0 ? Math.round((elapsed / (planned * 60)) * 100) : 0
  const mm = String(Math.floor(remaining / 60)).padStart(2, '0')
  const ss = String(remaining % 60).padStart(2, '0')

  const reset = () => {
    setRunning(false)
    setRemaining(planned * 60)
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: HTML5 drag-and-drop reorder target in edit mode
    <section
      data-widget="pomodoro"
      data-context-kind="widget"
      data-context-id="pomodoro"
      style={orderStyle(editCtx.order, 'pomodoro')}
      onDragOver={editCtx.editMode ? (e) => e.preventDefault() : undefined}
      onDragEnter={
        editCtx.editMode
          ? () => {
              if (editCtx.dragId && editCtx.dragId !== 'pomodoro') editCtx.setDragOverId('pomodoro')
            }
          : undefined
      }
      onDrop={
        editCtx.editMode
          ? (e) => {
              e.preventDefault()
              editCtx.dropWidget('pomodoro')
            }
          : undefined
      }
      className={cn(
        'h-full overflow-y-auto rounded-xl border bg-card p-4 transition-[opacity,box-shadow] duration-150',
        widgetSizeClass(sizeOf(editCtx, 'pomodoro')),
        editCtx.dragId === 'pomodoro'
          ? 'border-primary/40 opacity-40'
          : 'border-border/60 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_8px_24px_-12px_rgb(0_0_0/0.15)]',
        editCtx.dragOverId === 'pomodoro' &&
          'shadow-[0_0_0_2px_var(--primary),0_10px_28px_-10px_rgb(0_0_0/0.25)]',
      )}
    >
      <h2 className="mb-3 flex items-center gap-1 text-sm font-semibold">
        {editCtx.editMode && <DragHandle widgetId="pomodoro" label="Pomodoro" />}
        <Timer className="size-4" />
        <span className="flex-1">Pomodoro · {mode === 'focus' ? 'Focus' : 'Break'}</span>
        {editCtx.editMode && <WidgetSizeMenu widgetId="pomodoro" label="Pomodoro" />}
        {editCtx.editMode && (
          <IconBtn label="Hide Pomodoro widget" title="Hide widget" onClick={() => editCtx.hideWidget('pomodoro')}>
            <X className="size-4" />
          </IconBtn>
        )}
      </h2>
      <div className="flex flex-col items-center">
        <p
          className={cn('font-bold tabular-nums', size === '1:1' ? 'text-3xl' : 'text-5xl')}
          aria-live="off"
        >
          {mm}:{ss}
        </p>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Pomodoro progress">
          <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
        </div>
        <div className={cn('mt-3 flex items-center gap-2', size === '1:2' && 'flex-wrap justify-center')}>
          <Button
            size="sm"
            onClick={() => {
              if (remaining <= 0) reset()
              setRunning((r) => !r)
            }}
          >
            {running ? <Pause /> : <Play />} {running ? 'Pause' : 'Start'}
          </Button>
          <Button size="sm" variant="outline" onClick={reset}>
            <RotateCcw /> Reset
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              if (elapsed >= 60) {
                const mins = Math.max(1, Math.round(elapsed / 60))
                onLog(mins, mode, taskId || null)
                toast.success(`Logged ${mins} min`)
              }
              reset()
            }}
          >
            Log & stop
          </Button>
        </div>
        {size !== '1:1' && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-sm">
          <label className="flex items-center gap-1 text-muted-foreground">
            Focus
            <select
              aria-label="Focus minutes"
              className="rounded-md border bg-transparent px-1.5 py-1 text-foreground"
              value={focusMinutes}
              onChange={(e) => onSettings({ pomodoroMinutes: Number(e.target.value) })}
            >
              {[15, 25, 50, 90].map((m) => (
                <option key={m} value={m}>{m}m</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1 text-muted-foreground">
            Break
            <select
              aria-label="Break minutes"
              className="rounded-md border bg-transparent px-1.5 py-1 text-foreground"
              value={breakMinutes}
              onChange={(e) => onSettings({ breakMinutes: Number(e.target.value) })}
            >
              {[5, 10, 15].map((m) => (
                <option key={m} value={m}>{m}m</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1 text-muted-foreground">
            Task
            <select
              aria-label="Linked task"
              className="max-w-44 rounded-md border bg-transparent px-1.5 py-1 text-foreground"
              value={taskId}
              onChange={(e) => setTaskId(e.target.value)}
            >
              <option value="">None</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>{t.title || 'Untitled'}</option>
              ))}
            </select>
          </label>
          {taskId && (
            <button type="button" className="text-xs text-primary hover:underline" onClick={() => onOpenTask(taskId)}>
              Open task →
            </button>
          )}
        </div>
        )}
      </div>
    </section>
  )
}
