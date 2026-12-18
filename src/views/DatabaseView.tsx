import { useMemo, useState } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Columns3,
  LayoutGrid,
  List,
  Plus,
  Table2,
  Trash2,
} from '@/lib/icons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CellEditor, statusColor } from '@/components/database/CellEditor'
import type { WorkspaceApi } from '@/hooks/useWorkspace'
import {
  firstDateProperty,
  firstGroupableProperty,
  groupRows,
  makeView,
  queryRows,
} from '@/lib/database'
import { dateKey, parseDateKey } from '@/lib/productivity'
import type { DbView, Page, PropertyType, ViewType } from '@/lib/workspaceTypes'
import { cn } from '@/lib/utils'

interface DatabaseViewProps {
  workspace: WorkspaceApi
  databaseId: string
  navigate: (hash: string) => void
}

const VIEW_ICONS: Record<ViewType, typeof Table2> = {
  table: Table2,
  board: Columns3,
  calendar: CalendarDays,
  gallery: LayoutGrid,
  list: List,
}

const PROPERTY_TYPES: PropertyType[] = [
  'text',
  'number',
  'select',
  'multi-select',
  'status',
  'date',
  'checkbox',
  'url',
]

export function DatabaseView({ workspace, databaseId, navigate }: DatabaseViewProps) {
  const { pages, databases, updateDatabase, addRow, updateCell, archivePage, addProperty, upsertView, deleteView } =
    workspace
  const database = databases.find((d) => d.id === databaseId)
  const [activeViewId, setActiveViewId] = useState<string | null>(null)
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date()
    return { y: d.getFullYear(), m: d.getMonth() }
  })
  const [selectedDay, setSelectedDay] = useState<string>(dateKey())
  const [newPropName, setNewPropName] = useState('')
  const [newPropType, setNewPropType] = useState<PropertyType>('text')
  const [dragId, setDragId] = useState<string | null>(null)
  const [, setTick] = useState(0)

  const view: DbView | undefined =
    database?.views.find((v) => v.id === activeViewId) ?? database?.views[0]

  const rows = useMemo(() => {
    if (!database || !view) return []
    return queryRows(pages, database, view)
  }, [database, view, pages])

  if (!database) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-muted-foreground">
        Database not found.
      </div>
    )
  }

  const openRow = (page: Page) => navigate(`#/page/${page.id}`)

  const patchView = (patch: Partial<DbView>) => {
    if (!view) return
    upsertView(database.id, { ...view, ...patch })
  }

  const addViewOfType = (type: ViewType) => {
    const v = makeView(type.charAt(0).toUpperCase() + type.slice(1), type)
    if (type === 'board') v.groupByPropertyId = firstGroupableProperty(database)?.id ?? null
    if (type === 'calendar') v.datePropertyId = firstDateProperty(database)?.id ?? null
    upsertView(database.id, v)
    setActiveViewId(v.id)
  }

  const handleAddRow = (preset: Record<string, unknown> = {}) => {
    const row = addRow(database.id, preset as never)
    setTick((t) => t + 1)
    return row
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Header */}
      <div className="shrink-0 px-4 pt-6 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="text-4xl leading-none">{database.icon}</span>
          <Input
            value={database.title}
            aria-label="Database title"
            onChange={(e) => updateDatabase(database.id, { title: e.target.value })}
            className="h-11 max-w-md border-transparent bg-transparent text-3xl font-bold shadow-none focus-visible:border-input"
          />
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {rows.length} {rows.length === 1 ? 'row' : 'rows'}
        </p>
      </div>

      {/* View tabs + add view */}
      <div className="flex shrink-0 flex-wrap items-center gap-1 border-b px-4 pt-3 sm:px-8" role="tablist" aria-label="Database views">
        {database.views.map((v) => {
          const Icon = VIEW_ICONS[v.type]
          const active = view?.id === v.id
          return (
            <span key={v.id} className="group flex items-center">
              <button
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveViewId(v.id)}
                className={cn(
                  'flex items-center gap-1.5 rounded-t-md px-2.5 py-1.5 text-sm font-medium',
                  active ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent/60',
                )}
              >
                <Icon className="size-4" /> {v.name}
              </button>
              {database.views.length > 1 && (
                <button
                  type="button"
                  aria-label={`Delete view ${v.name}`}
                  title="Delete view"
                  className="hidden rounded px-1 text-muted-foreground hover:text-destructive group-hover:block"
                  onClick={() => {
                    deleteView(database.id, v.id)
                    setActiveViewId(null)
                  }}
                >
                  ×
                </button>
              )}
            </span>
          )
        })}
        <fieldset className="m-0 flex items-center gap-0.5 border-0 p-0 pb-0.5">
          <legend className="sr-only">Add view</legend>
          {(Object.keys(VIEW_ICONS) as ViewType[]).map((t) => {
            const Icon = VIEW_ICONS[t]
            return (
              <Button
                key={t}
                variant="ghost"
                size="icon-sm"
                title={`New ${t} view`}
                aria-label={`New ${t} view`}
                onClick={() => addViewOfType(t)}
              >
                <Icon className="size-4 opacity-70" />
              </Button>
            )
          })}
        </fieldset>
        <Button size="sm" className="ml-auto mb-1" onClick={() => handleAddRow()}>
          <Plus /> New
        </Button>
      </div>

      {/* View settings */}
      {view && (
        <div className="flex shrink-0 flex-wrap items-center gap-3 border-b px-4 py-2 text-sm sm:px-8">
          {view.type === 'board' && (
            <label className="flex items-center gap-1.5 text-muted-foreground">
              Group by
              <select
                aria-label="Group by property"
                className="rounded-md border bg-transparent px-1.5 py-1 text-foreground"
                value={view.groupByPropertyId ?? ''}
                onChange={(e) => patchView({ groupByPropertyId: e.target.value || null })}
              >
                <option value="">None</option>
                {database.schema
                  .filter((p) => p.type === 'select' || p.type === 'status' || p.type === 'multi-select')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {view.type === 'calendar' && (
            <label className="flex items-center gap-1.5 text-muted-foreground">
              Date property
              <select
                aria-label="Calendar date property"
                className="rounded-md border bg-transparent px-1.5 py-1 text-foreground"
                value={view.datePropertyId ?? ''}
                onChange={(e) => patchView({ datePropertyId: e.target.value || null })}
              >
                <option value="">None</option>
                {database.schema
                  .filter((p) => p.type === 'date')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <label className="flex items-center gap-1.5 text-muted-foreground">
            Sort by
            <select
              aria-label="Sort property"
              className="rounded-md border bg-transparent px-1.5 py-1 text-foreground"
              value={view.sortPropertyId ?? ''}
              onChange={(e) => patchView({ sortPropertyId: e.target.value || null })}
            >
              <option value="">None</option>
              <option value="title">Title</option>
              {database.schema.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {view.sortPropertyId && (
            <button
              type="button"
              className="rounded border px-1.5 py-0.5 text-xs hover:bg-accent"
              onClick={() => patchView({ sortDirection: view.sortDirection === 'asc' ? 'desc' : 'asc' })}
            >
              {view.sortDirection === 'asc' ? '↑ Asc' : '↓ Desc'}
            </button>
          )}
        </div>
      )}

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-auto px-4 py-4 sm:px-8">
        {view?.type === 'table' && (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
                  <th className="min-w-44 px-2 py-2 font-medium">Name</th>
                  {database.schema.map((prop) => (
                    <th key={prop.id} className="min-w-36 px-2 py-2 font-medium">
                      {prop.name}
                      <span className="ml-1 text-[10px] uppercase opacity-60">{prop.type}</span>
                    </th>
                  ))}
                  <th className="w-10" aria-label="Row actions" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} data-context-kind="task" data-context-id={row.id} className="group border-b last:border-0 hover:bg-accent/40">
                    <td className="px-2 py-1">
                      <button
                        type="button"
                        className="flex w-full items-center gap-1.5 truncate text-left font-medium hover:underline"
                        onClick={() => openRow(row)}
                      >
                        <span>{row.icon}</span>
                        <span className="truncate">{row.title || 'Untitled'}</span>
                      </button>
                    </td>
                    {database.schema.map((prop) => (
                      <td key={prop.id} className="px-1 py-1">
                        <CellEditor
                          property={prop}
                          value={row.properties[prop.id] ?? null}
                          onChange={(v) => updateCell(row.id, prop.id, v)}
                        />
                      </td>
                    ))}
                    <td className="px-1 py-1">
                      <button
                        type="button"
                        aria-label={`Delete row ${row.title || 'Untitled'}`}
                        className="rounded p-1 text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100"
                        onClick={() => archivePage(row.id)}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={database.schema.length + 2} className="px-3 py-8 text-center text-muted-foreground">
                      No rows yet. Click <strong>New</strong> to add one.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <button
              type="button"
              className="flex w-full items-center gap-1.5 px-3 py-2 text-sm text-muted-foreground hover:bg-accent/60"
              onClick={() => handleAddRow()}
            >
              <Plus className="size-4" /> New page
            </button>
          </div>
        )}

        {view?.type === 'board' && (
          <div className="flex gap-3 overflow-x-auto pb-2">
            {groupRows(rows, database, view.groupByPropertyId).map((group) => (
              // biome-ignore lint/a11y/noStaticElementInteractions: HTML5 drag-and-drop target column
              <div
                key={group.key}
                className="flex w-72 shrink-0 flex-col rounded-xl bg-muted/40 p-2"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  if (!dragId || !view.groupByPropertyId) return
                  updateCell(dragId, view.groupByPropertyId, group.key === '__empty__' ? null : group.key)
                  setDragId(null)
                }}
              >
                <div className="flex items-center gap-2 px-1 py-1.5">
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-xs font-medium',
                      statusColor(group.label),
                    )}
                  >
                    {group.label}
                  </span>
                  <span className="text-xs text-muted-foreground">{group.rows.length}</span>
                </div>
                <div className="space-y-2">
                  {group.rows.map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      data-context-kind="task"
                      data-context-id={row.id}
                      draggable
                      onDragStart={() => setDragId(row.id)}
                      onDragEnd={() => setDragId(null)}
                      onClick={() => openRow(row)}
                      className="w-full cursor-grab rounded-lg border border-border/60 bg-card p-3 text-left shadow-[0_1px_2px_rgb(0_0_0/0.05),0_8px_24px_-12px_rgb(0_0_0/0.15)] active:cursor-grabbing"
                    >
                      <span className="flex items-center gap-1.5 font-medium">
                        <span>{row.icon}</span>
                        <span className="truncate">{row.title || 'Untitled'}</span>
                      </span>
                      <span className="mt-2 flex flex-wrap gap-1">
                        {database.schema.slice(0, 3).map((prop) => {
                          const v = row.properties[prop.id]
                          if (v == null || v === '') return null
                          return (
                            <span key={prop.id} className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                              {Array.isArray(v) ? v.join(', ') : String(v)}
                            </span>
                          )
                        })}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="mt-2 flex items-center gap-1 rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-accent"
                  onClick={() => {
                    const propId = view.groupByPropertyId
                    if (!propId) {
                      handleAddRow()
                      return
                    }
                    const groupProp = database.schema.find((p) => p.id === propId)
                    handleAddRow({
                      [propId]:
                        group.key === '__empty__'
                          ? null
                          : groupProp?.type === 'multi-select'
                            ? [group.key]
                            : group.key,
                    })
                  }}
                >
                  <Plus className="size-4" /> New
                </button>
              </div>
            ))}
          </div>
        )}

        {view?.type === 'calendar' && (
          <CalendarGrid
            month={calMonth}
            setMonth={setCalMonth}
            rows={rows}
            datePropertyIds={view.datePropertyId ? [view.datePropertyId] : []}
            selectedDay={selectedDay}
            onSelectDay={(d) => setSelectedDay(d)}
            onOpen={openRow}
            onAddOn={(d) =>
              handleAddRow(view.datePropertyId ? { [view.datePropertyId]: d } : {})
            }
          />
        )}

        {view?.type === 'gallery' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {rows.map((row) => (
              <button
                key={row.id}
                type="button"
                data-context-kind="task"
                data-context-id={row.id}
                onClick={() => openRow(row)}
                className="rounded-xl border border-border/60 bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md"
              >
                <span className="text-3xl">{row.icon}</span>
                <span className="mt-2 block truncate font-semibold">{row.title || 'Untitled'}</span>
                <span className="mt-2 block space-y-1 text-xs text-muted-foreground">
                  {database.schema.slice(0, 4).map((prop) => {
                    const v = row.properties[prop.id]
                    if (v == null || v === '' || (Array.isArray(v) && v.length === 0)) return null
                    return (
                      <span key={prop.id} className="block truncate">
                        {prop.name}: {Array.isArray(v) ? v.join(', ') : String(v)}
                      </span>
                    )
                  })}
                </span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleAddRow()}
              className="flex min-h-32 items-center justify-center rounded-xl border border-dashed text-muted-foreground hover:bg-accent/50"
            >
              <Plus className="mr-1 size-4" /> New page
            </button>
          </div>
        )}

        {view?.type === 'list' && (
          <ul className="divide-y rounded-lg border">
            {rows.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  data-context-kind="task"
                  data-context-id={row.id}
                  onClick={() => openRow(row)}
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-accent/60"
                >
                  <span>{row.icon}</span>
                  <span className="font-medium">{row.title || 'Untitled'}</span>
                  <span className="ml-auto truncate text-sm text-muted-foreground">
                    {database.schema
                      .slice(0, 3)
                      .map((p) => row.properties[p.id])
                      .filter((v) => v != null && v !== '')
                      .map((v) => (Array.isArray(v) ? v.join(', ') : String(v)))
                      .join(' · ')}
                  </span>
                </button>
              </li>
            ))}
            {rows.length === 0 && (
              <li className="px-3 py-8 text-center text-muted-foreground">No rows yet.</li>
            )}
          </ul>
        )}
      </div>

      {/* Add property */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t px-4 py-2.5 sm:px-8">
        <Input
          value={newPropName}
          onChange={(e) => setNewPropName(e.target.value)}
          placeholder="New property name…"
          aria-label="New property name"
          className="h-8 w-44"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && newPropName.trim()) {
              addProperty(database.id, newPropName.trim(), newPropType, newPropType === 'status' ? ['Not started', 'In progress', 'Done'] : [])
              setNewPropName('')
            }
          }}
        />
        <select
          aria-label="New property type"
          className="h-8 rounded-md border bg-transparent px-1.5 text-sm"
          value={newPropType}
          onChange={(e) => setNewPropType(e.target.value as PropertyType)}
        >
          {PROPERTY_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          size="sm"
          disabled={!newPropName.trim()}
          onClick={() => {
            addProperty(database.id, newPropName.trim(), newPropType, newPropType === 'status' ? ['Not started', 'In progress', 'Done'] : [])
            setNewPropName('')
          }}
        >
          <Plus /> Property
        </Button>
        <span className="ml-auto text-xs text-muted-foreground">Calendar & board views update automatically.</span>
      </div>
    </div>
  )
}

export function CalendarGrid({
  month,
  setMonth,
  rows,
  datePropertyIds,
  selectedDay,
  onSelectDay,
  onOpen,
  onAddOn,
}: {
  month: { y: number; m: number }
  setMonth: (m: { y: number; m: number }) => void
  rows: Page[]
  /** Cell keys that may hold a row's `YYYY-MM-DD`; first match wins. */
  datePropertyIds: string[]
  selectedDay: string
  onSelectDay: (day: string) => void
  onOpen: (page: Page) => void
  onAddOn: (day: string) => void
}) {
  const first = new Date(month.y, month.m, 1)
  const startOffset = (first.getDay() + 6) % 7 // Monday start
  const gridStart = new Date(month.y, month.m, 1 - startOffset)
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i)
    return { day: dateKey(d), inMonth: d.getMonth() === month.m }
  })

  const byDay = new Map<string, Page[]>()
  for (const r of rows) {
    const day = datePropertyIds
      .map((id) => r.properties[id])
      .find((v): v is string => typeof v === 'string' && v !== '')
    if (!day) continue
    const arr = byDay.get(day) ?? []
    arr.push(r)
    byDay.set(day, arr)
  }
  const today = dateKey()
  const monthName = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const shift = (delta: number) => {
    const d = new Date(month.y, month.m + delta, 1)
    setMonth({ y: d.getFullYear(), m: d.getMonth() })
  }

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <Button variant="ghost" size="icon-sm" aria-label="Previous month" onClick={() => shift(-1)}>
          <ChevronLeft />
        </Button>
        <h3 className="min-w-44 text-center font-semibold">{monthName}</h3>
        <Button variant="ghost" size="icon-sm" aria-label="Next month" onClick={() => shift(1)}>
          <ChevronRight />
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            const d = new Date()
            setMonth({ y: d.getFullYear(), m: d.getMonth() })
            onSelectDay(today)
          }}
        >
          Today
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <div key={d} className="py-1 font-medium">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map(({ day, inMonth }) => {
          const dayRows = byDay.get(day) ?? []
          const dayNum = Number(day.slice(8))
          return (
            <div
              key={day}
              className={cn(
                'min-h-20 rounded-md border p-1.5 text-left align-top',
                !inMonth && 'opacity-45',
                day === today && 'border-primary/60',
                day === selectedDay && 'bg-accent',
              )}
            >
              <button
                type="button"
                onClick={() => onSelectDay(day)}
                aria-label={`Select ${day}`}
                className={cn('rounded px-0.5 text-xs font-medium hover:bg-accent', day === today && 'text-primary')}
              >
                {dayNum}
              </button>
              <span className="mt-0.5 block space-y-0.5">
                {dayRows.slice(0, 3).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className="block w-full cursor-pointer truncate rounded bg-primary/15 px-1 py-px text-left text-[11px] hover:bg-primary/25"
                    onClick={() => onOpen(r)}
                  >
                    {r.icon} {r.title || 'Untitled'}
                  </button>
                ))}
                {dayRows.length > 3 && (
                  <span className="block text-[11px] text-muted-foreground">+{dayRows.length - 3} more</span>
                )}
              </span>
            </div>
          )
        })}
      </div>
      <div className="mt-4 rounded-lg border p-3">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold">
            {parseDateKey(selectedDay).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
          </h4>
          <Button size="sm" variant="outline" onClick={() => onAddOn(selectedDay)}>
            <Plus /> Add here
          </Button>
        </div>
        <ul className="mt-2 space-y-1">
          {(byDay.get(selectedDay) ?? []).map((r) => (
            <li key={r.id}>
              <button type="button" className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent" onClick={() => onOpen(r)}>
                <span>{r.icon}</span> {r.title || 'Untitled'}
              </button>
            </li>
          ))}
          {(byDay.get(selectedDay) ?? []).length === 0 && (
            <li className="px-2 py-2 text-sm text-muted-foreground">Nothing scheduled.</li>
          )}
        </ul>
      </div>
    </div>
  )
}
