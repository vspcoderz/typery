import { useMemo, useState } from 'react'
import { CalendarDays, Plus, Trash2 } from '@/lib/icons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { parseDateKey } from '@/lib/productivity'
import { EVENT_DATE_PROPERTY } from '@/lib/database'
import { CalendarGrid } from './DatabaseView'
import type { WorkspaceApi } from '@/hooks/useWorkspace'
import { dateKey } from '@/lib/productivity'
import type { Page } from '@/lib/workspaceTypes'

interface CalendarPageProps {
  workspace: WorkspaceApi
  navigate: (hash: string) => void
}

export function CalendarPage({ workspace, navigate }: CalendarPageProps) {
  const { pages, productivity, tasksDatabase, toggleHabit, addEvent, deleteEvent } = workspace
  const now = new Date()
  const [month, setMonth] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const [selectedDay, setSelectedDay] = useState(dateKey())

  const tasksDb = tasksDatabase
  const dueProp = tasksDb?.schema.find((p) => p.type === 'date') ?? null
  const taskRows = useMemo(
    () =>
      tasksDb
        ? pages.filter((p) => p.databaseId === tasksDb.id && !p.archived)
        : [],
    [pages, tasksDb],
  )

  const [eventTitle, setEventTitle] = useState('')
  const [eventTime, setEventTime] = useState('')

  const templatePage: Page = {
    id: 'template',
    title: '',
    icon: '🗓️',
    cover: null,
    parentId: null,
    blocks: [],
    kind: 'page',
    tags: [],
    favorite: false,
    archived: false,
    databaseId: tasksDb?.id ?? null,
    properties: {},
    completedAt: null,
    createdAt: 0,
    updatedAt: 0,
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: templatePage is a stable-shape local; key deps are the ids it derives from
  const combinedRows = useMemo<Page[]>(() => {
    // Events carry their own date key so they show up even when the tasks
    // database has no date property (or was deleted).
    const eventRows: Page[] = productivity.events.map((e) => ({
      ...templatePage,
      id: `event:${e.id}`,
      title: e.title,
      icon: '🗓️',
      properties: { [EVENT_DATE_PROPERTY]: e.date },
    }))
    return [...taskRows, ...eventRows]
  }, [taskRows, productivity.events, tasksDb?.id])

  const dayEvents = productivity.events
    .filter((e) => e.date === selectedDay)
    .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))

  const open = (page: Page) => {
    if (page.id.startsWith('event:')) {
      const ev = productivity.events.find((e) => e.id === page.id.slice(6))
      if (ev) setSelectedDay(ev.date)
      return
    }
    navigate(`#/page/${page.id}`)
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-8">
        <h1 className="text-3xl font-bold tracking-tight">Calendar</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tasks by due date{tasksDb ? ` · from ${tasksDb.icon} ${tasksDb.title}` : ''} · {productivity.events.length} events.
        </p>
        <div className="mt-5">
          <CalendarGrid
            month={month}
            setMonth={setMonth}
            rows={combinedRows}
            datePropertyIds={[dueProp?.id, EVENT_DATE_PROPERTY].filter((id): id is string => !!id)}
            selectedDay={selectedDay}
            onSelectDay={setSelectedDay}
            onOpen={open}
            onAddOn={(day) => {
              if (!tasksDb) return
              const props: Record<string, unknown> = {}
              if (dueProp) props[dueProp.id] = day
              const row = workspace.addRow(tasksDb.id, props as never)
              navigate(`#/page/${row.id}`)
            }}
          />
        </div>

        <div className="mt-6 rounded-xl border border-border/60 bg-card p-4 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_8px_24px_-12px_rgb(0_0_0/0.15)]">
          <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <CalendarDays className="size-4" />
            Events on{' '}
            {parseDateKey(selectedDay).toLocaleDateString(undefined, {
              weekday: 'long',
              month: 'short',
              day: 'numeric',
            })}
          </h2>
          {dayEvents.length === 0 ? (
            <p className="text-sm text-muted-foreground">No events this day.</p>
          ) : (
            <ul className="space-y-1">
              {dayEvents.map((event) => (
                <li
                  key={event.id}
                  className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent/60"
                >
                  <span className="w-14 shrink-0 text-xs text-muted-foreground tabular-nums">
                    {event.time ?? 'All day'}
                  </span>
                  <span className="min-w-0 flex-1 truncate">🗓️ {event.title}</span>
                  <button
                    type="button"
                    aria-label={`Delete event ${event.title}`}
                    title="Delete event"
                    className="shrink-0 rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => deleteEvent(event.id)}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="mt-3 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (!eventTitle.trim()) return
              addEvent({
                title: eventTitle.trim(),
                date: selectedDay,
                time: eventTime || null,
              })
              setEventTitle('')
              setEventTime('')
            }}
          >
            <Input
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
              placeholder="New event — e.g. Dentist"
              aria-label="Event title"
              className="min-w-44 flex-1"
            />
            <Input
              type="time"
              value={eventTime}
              onChange={(e) => setEventTime(e.target.value)}
              aria-label="Event time"
              className="w-32"
            />
            <Button type="submit" size="sm" disabled={!eventTitle.trim()}>
              <Plus /> Add event
            </Button>
          </form>
        </div>

        <div className="mt-6 rounded-xl border border-border/60 bg-card p-4 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_8px_24px_-12px_rgb(0_0_0/0.15)]">
          <h2 className="mb-2 text-sm font-semibold">Habits on {selectedDay}</h2>
          {productivity.habits.length === 0 ? (
            <p className="text-sm text-muted-foreground">No habits yet — add them on the Dashboard.</p>
          ) : (
            <ul className="space-y-1">
              {productivity.habits.map((h) => (
                <li key={h.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    aria-label={`${h.name} on ${selectedDay}`}
                    className="size-4 accent-primary"
                    checked={!!h.logs[selectedDay]}
                    onChange={() => toggleHabit(h.id, selectedDay)}
                  />
                  <span>{h.icon} {h.name}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
