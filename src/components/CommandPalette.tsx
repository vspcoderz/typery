import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CalendarDays,
  Check,
  ChevronRight,
  Database,
  FilePlus2,
  FileText,
  Home,
  LayoutGrid,
  Plus,
  Search,
  X,
} from '@/lib/icons'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { blocksToText } from '@/lib/blocksText'
import { dateKey } from '@/lib/productivity'
import type { WorkspaceApi } from '@/hooks/useWorkspace'
import { formatRelative } from '@/lib/utils'
import { cn } from '@/lib/utils'

export const RECENTS_KEY = 'typery.recentPages.v1'

type Tab = 'all' | 'page' | 'task' | 'db' | 'action'

const TABS: { id: Tab; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'all', label: 'All', icon: LayoutGrid },
  { id: 'page', label: 'Pages', icon: FileText },
  { id: 'task', label: 'Tasks', icon: Check },
  { id: 'db', label: 'Databases', icon: Database },
  { id: 'action', label: 'Actions', icon: Plus },
]

interface Item {
  key: string
  type: Tab | 'create'
  icon: React.ReactNode
  label: string
  subtext: string
  meta: string
  meta2?: string
  run: () => void
}

interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspace: WorkspaceApi
  navigate: (hash: string) => void
}

function IconBox({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-base">
      {children}
    </span>
  )
}

function SectionHeader({ title, right }: { title: string; right?: string }) {
  return (
    <div className="flex items-center justify-between px-3 pt-3 pb-1.5">
      <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{title}</p>
      {right && <p className="text-[11px] text-muted-foreground">{right}</p>}
    </div>
  )
}

export function CommandPalette({ open, onOpenChange, workspace, navigate }: CommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<Tab>('all')
  const [index, setIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) {
      setQuery('')
      setTab('all')
      setIndex(0)
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [open])

  const close = () => onOpenChange(false)

  const { actions, databases, pages, tasks } = useMemo(() => {
    const tasksDb = workspace.tasksDatabase
    const statusProp = tasksDb?.schema.find((p) => p.type === 'status') ?? null
    const dueProp = tasksDb?.schema.find((p) => p.type === 'date') ?? null

    const actions: Item[] = [
      {
        key: 'act-page',
        type: 'action',
        icon: <FilePlus2 className="size-4" />,
        label: 'New page',
        subtext: 'Create a blank page',
        meta: 'Action',
        run: () => {
          const p = workspace.createPage()
          navigate(`#/page/${p.id}`)
        },
      },
      {
        key: 'act-db',
        type: 'action',
        icon: <Database className="size-4" />,
        label: 'New database',
        subtext: 'Table, board, calendar and gallery views',
        meta: 'Action',
        run: () => {
          const db = workspace.createDatabase()
          navigate(`#/db/${db.id}`)
        },
      },
      {
        key: 'act-task',
        type: 'action',
        icon: <Check className="size-4" />,
        label: 'New task',
        subtext: tasksDb ? `Add to ${tasksDb.title} due today` : 'Create a tasks database',
        meta: 'Action',
        run: () => {
          const db = tasksDb ?? workspace.createDatabase({ preset: 'tasks' })
          const due = db.schema.find((s) => s.type === 'date')
          const row = workspace.addRow(db.id, due ? { [due.id]: dateKey() } : {})
          navigate(`#/page/${row.id}`)
        },
      },
      {
        key: 'act-dash',
        type: 'action',
        icon: <Home className="size-4" />,
        label: 'Go to Dashboard',
        subtext: 'Tasks, habits, focus and goals',
        meta: 'View',
        run: () => navigate('#/dashboard'),
      },
      {
        key: 'act-cal',
        type: 'action',
        icon: <CalendarDays className="size-4" />,
        label: 'Go to Calendar',
        subtext: 'Plan by due date',
        meta: 'View',
        run: () => navigate('#/calendar'),
      },
    ]

    const databases: Item[] = workspace.databases.map((db) => {
      const rowCount = workspace.pages.filter((p) => p.databaseId === db.id && !p.archived).length
      return {
        key: `db-${db.id}`,
        type: 'db' as Tab,
        icon: <span>{db.icon}</span>,
        label: db.title || 'Untitled database',
        subtext: db.schema.length ? db.schema.map((s) => s.name).slice(0, 4).join(' · ') : 'Empty schema',
        meta: 'Database',
        meta2: `${rowCount} rows`,
        run: () => navigate(`#/db/${db.id}`),
      }
    })

    const tasks: Item[] = workspace.pages
      .filter((p) => p.databaseId && !p.archived)
      .map((p) => {
        const status = statusProp ? String(p.properties[statusProp.id] ?? '') : ''
        const due = dueProp ? String(p.properties[dueProp.id] ?? '') : ''
        return {
          key: `task-${p.id}`,
          type: 'task' as Tab,
          icon: <span>{p.icon}</span>,
          label: p.title || 'Untitled',
          subtext: [status, due ? `Due ${due}` : ''].filter(Boolean).join(' · ') || 'Task',
          meta: 'Task',
          meta2: due || undefined,
          run: () => navigate(`#/page/${p.id}`),
        }
      })

    const pages: Item[] = workspace.pages
      .filter((p) => !p.archived && !p.databaseId)
      .map((p) => {
        let text = blocksToText(p.blocks)
        const titleText = (p.title || '').trim().toLowerCase()
        if (titleText && text.toLowerCase().startsWith(titleText)) {
          text = text.slice(titleText.length).trim()
        }
        return {
          key: `page-${p.id}`,
          type: 'page' as Tab,
          icon: <span>{p.icon}</span>,
          label: p.title || 'Untitled',
          subtext: p.kind === 'drawing' ? 'Drawing board' : text ? text.slice(0, 90) : 'Empty page',
          meta: p.favorite ? 'Favorite' : p.kind === 'drawing' ? 'Drawing' : 'Page',
          meta2: formatRelative(p.updatedAt),
          run: () => navigate(`#/page/${p.id}`),
        }
      })

    return { actions, databases, pages, tasks }
  }, [workspace, navigate])

  // biome-ignore lint/correctness/useExhaustiveDependencies: reads localStorage recents when the palette opens
  const recentItems = useMemo<Item[]>(() => {
    let ids: string[] = []
    try {
      const raw = localStorage.getItem(RECENTS_KEY)
      const parsed = raw ? (JSON.parse(raw) as unknown) : []
      if (Array.isArray(parsed)) ids = parsed.filter((x): x is string => typeof x === 'string')
    } catch {
      ids = []
    }
    const byId = new Map(pages.map((item) => [item.key.slice(5), item]))
    const fromRecents = ids.map((id) => byId.get(id)).filter((x): x is Item => x != null)
    if (fromRecents.length > 0) return fromRecents.slice(0, 6)
    return [...workspace.pages]
      .filter((p) => !p.archived && !p.databaseId)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 6)
      .map((p) => pages.find((item) => item.key === `page-${p.id}`))
      .filter((x): x is Item => x != null)
  }, [open, pages, workspace.pages])

  const q = query.trim().toLowerCase()
  const searching = q !== ''

  const results = useMemo<Item[]>(() => {
    if (!searching) return []
    const match = (item: Item) => {
      if (item.label.toLowerCase().includes(q) || item.subtext.toLowerCase().includes(q)) return true
      const pageId = item.key.replace(/^(page|task)-/, '')
      const page = workspace.pages.find((p) => p.id === pageId)
      return page ? blocksToText(page.blocks).toLowerCase().includes(q) : false
    }
    let list = [...actions, ...databases, ...tasks, ...pages].filter(match)
    if (tab !== 'all') list = list.filter((i) => i.type === tab)
    if (q && (tab === 'all' || tab === 'page' || tab === 'action')) {
      list = [
        ...list,
        {
          key: 'create-page',
          type: 'create',
          icon: <Plus className="size-4" />,
          label: `Create page “${query.trim()}”`,
          subtext: 'Start a new page with this title',
          meta: 'Action',
          run: () => {
            const p = workspace.createPage({ title: query.trim() })
            navigate(`#/page/${p.id}`)
          },
        } satisfies Item,
      ]
    }
    return list
  }, [searching, q, query, tab, actions, databases, tasks, pages, workspace, navigate])

  const homeItems = useMemo<Item[]>(() => {
    let list = [...actions, ...recentItems]
    if (tab !== 'all') {
      list = [...actions, ...databases, ...tasks, ...pages].filter((i) => i.type === tab)
    }
    return list
  }, [tab, actions, databases, tasks, pages, recentItems])

  const items = searching ? results : homeItems
  const safeIndex = Math.min(index, Math.max(0, items.length - 1))

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${safeIndex}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [safeIndex])

  const runItem = (item: Item | undefined) => {
    if (!item) return
    close()
    item.run()
  }

  const renderRow = (item: Item, i: number) => (
    <button
      key={item.key}
      type="button"
      data-index={i}
      onMouseEnter={() => setIndex(i)}
      onClick={() => runItem(item)}
      className={cn(
        'group flex w-full items-center gap-3.5 rounded-lg px-3 py-2.5 text-left',
        i === safeIndex && 'bg-accent',
      )}
    >
      <IconBox>{item.icon}</IconBox>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{item.label}</span>
        <span className="block truncate text-xs text-muted-foreground">{item.subtext}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-xs text-muted-foreground">{item.meta}</span>
        {item.meta2 && <span className="block text-[11px] text-muted-foreground/70">{item.meta2}</span>}
      </span>
      <ChevronRight
        className={cn(
          'size-4 shrink-0 text-muted-foreground transition-opacity',
          i === safeIndex ? 'opacity-100' : 'opacity-0',
        )}
      />
    </button>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl overflow-hidden p-0" aria-label="Search and commands">
        <DialogTitle className="sr-only">Search and commands</DialogTitle>
        <DialogDescription className="sr-only">
          Search pages, tasks and databases, or run a command. Press Enter to open the selected result.
        </DialogDescription>

        {/* Input row */}
        <div className="flex items-center gap-2 border-b px-4 py-1.5">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          {tab !== 'all' && (
            <button
              type="button"
              onClick={() => setTab('all')}
              aria-label={`Clear filter ${TABS.find((t) => t.id === tab)?.label}`}
              className="flex shrink-0 animate-in items-center gap-1 rounded-md bg-accent px-1.5 py-0.5 text-xs font-medium fade-in"
            >
              {TABS.find((t) => t.id === tab)?.label}
              <X className="size-3" />
            </button>
          )}
          <Input
            ref={inputRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setIndex(0) }}
            placeholder="Search pages, tasks, databases…"
            aria-label="Search pages and commands"
            className="border-0 shadow-none focus-visible:ring-0"
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setIndex((i) => Math.min(items.length - 1, i + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setIndex((i) => Math.max(0, i - 1))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                runItem(items[safeIndex])
              }
            }}
          />
          <button
            type="button"
            onClick={close}
            aria-label="Close search"
            className="flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            ESC
          </button>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Filter tabs */}
        <fieldset className="m-0 flex gap-1.5 overflow-x-auto border-0 border-b px-3.5 py-2.5">
          <legend className="sr-only">Filter results</legend>
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => { setTab(id); setIndex(0) }}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap',
                tab === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </fieldset>

        {/* Results */}
        <div ref={listRef} className="max-h-[380px] overflow-y-auto p-2">
          {!searching && tab === 'all' ? (
            <>
              <SectionHeader title="Quick actions" />
              {actions.map((item, i) => renderRow(item, i))}
              <SectionHeader title="Recent" right={recentItems.length ? 'Recently used' : undefined} />
              {recentItems.map((item, i) => renderRow(item, actions.length + i))}
            </>
          ) : items.length === 0 ? (
            <div className="px-3 py-10 text-center">
              <Search className="mx-auto size-6 text-muted-foreground opacity-50" />
              <p className="mt-2 text-sm text-muted-foreground">
                {searching ? `No results for “${query.trim()}”` : 'Nothing here yet.'}
              </p>
              {searching && tab !== 'all' && tab !== 'page' && (
                <p className="mt-1 text-xs text-muted-foreground">Try the All or Pages filter to create a page.</p>
              )}
            </div>
          ) : (
            <>
              <SectionHeader
                title={searching ? 'Search results' : 'Results'}
                right={`${items.length} ${items.length === 1 ? 'result' : 'results'}`}
              />
              {items.map((item, i) => renderRow(item, i))}
            </>
          )}
        </div>

        {/* Footer hints */}
        <div className="flex items-center gap-4 border-t px-4 py-2.5 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <kbd className="rounded border px-1 py-px font-mono text-[10px]">↑↓</kbd> Navigate
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="rounded border px-1 py-px font-mono text-[10px]">↵</kbd> Open
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="rounded border px-1 py-px font-mono text-[10px]">esc</kbd> Close
          </span>
          <span className="ml-auto hidden sm:inline">Typery Search</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
