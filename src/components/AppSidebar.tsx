import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  FilePlus2,
  PanelLeftClose,
  Flame,
  PenTool,
  Settings,
  Home,
  Moon,
  Plus,
  Search,
  Star,
  Sun,
  Trash2,
} from '@/lib/icons'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ScrollArea } from '@/components/ui/scroll-area'
import { SettingsDialog } from '@/components/SettingsDialog'
import { dateKey } from '@/lib/productivity'
import type { WorkspaceApi } from '@/hooks/useWorkspace'
import type { ThemeSetting } from '@/lib/types'
import type { Database as WorkspaceDatabase, Page } from '@/lib/workspaceTypes'
import { cn } from '@/lib/utils'

export type Route =
  | { name: 'dashboard' }
  | { name: 'calendar' }
  | { name: 'habits' }
  | { name: 'page'; id: string }
  | { name: 'db'; id: string }
  | { name: 'trash' }
  | { name: 'notfound' }

interface AppSidebarProps {
  workspace: WorkspaceApi
  route: Route
  navigate: (hash: string) => void
  onOpenPalette: () => void
  themeSetting: ThemeSetting
  resolvedTheme: 'light' | 'dark'
  collapsed: boolean
  onToggleDesktop: () => void
  onSetDesktopCollapsed: (v: boolean) => void
  onToggleMobile: () => void
  onThemeChange: (t: ThemeSetting) => void
  onImportBackup: (file: File) => void
  onImportMarkdown: (files: FileList) => void
  onExportBackup: () => void
  onExportZip: () => void
  onPasteFromClipboard: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
}

function NavRow({
  active,
  onClick,
  icon,
  label,
  contextKind,
  contextId,
}: {
  active: boolean
  onClick: () => void
  icon: React.ReactNode
  label: string
  contextKind?: string
  contextId?: string
}) {
  return (
    <button
      type="button"
      data-context-kind={contextKind}
      data-context-id={contextId}
      onClick={onClick}
      aria-current={active || undefined}
      className={cn(
        'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm',
        active ? 'bg-accent font-medium' : 'font-medium text-muted-foreground hover:bg-accent/70 hover:text-foreground',
      )}
    >
      <span className="shrink-0">{icon}</span>
      <span className="truncate">{label}</span>
    </button>
  )
}

export function AppSidebar(props: AppSidebarProps) {
  const {
    workspace,
    route,
    navigate,
    onOpenPalette,
    themeSetting,
    resolvedTheme,
    collapsed,
    onToggleDesktop,
    onSetDesktopCollapsed,
    onToggleMobile,
    onThemeChange,
    onImportBackup,
    onImportMarkdown,
    onExportBackup,
    onExportZip,
    onPasteFromClipboard,
    mobileOpen,
    onCloseMobile,
  } = props
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('typery.sidebarWidth.v1'))
      if (Number.isFinite(saved) && saved >= 200 && saved <= 440) return saved
    } catch {
      /* ignore */
    }
    return 256
  })
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : false,
  )
  const [widthDragging, setWidthDragging] = useState(false)
  const dragCleanupRef = useRef<(() => void) | null>(null)
  useEffect(() => () => dragCleanupRef.current?.(), [])
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = () => setIsDesktop(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  useEffect(() => {
    if (!mobileOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mobileOpen, onCloseMobile])
  /** Collapsed (desktop) and hidden off-canvas: nothing inside is interactive. */
  const autoHidden = collapsed && isDesktop
  const sidebarWidthRef = useRef(sidebarWidth)
  sidebarWidthRef.current = sidebarWidth
  const persistSidebarWidth = (w: number) => {
    try {
      localStorage.setItem('typery.sidebarWidth.v1', String(w))
    } catch {
      /* ignore */
    }
  }
  const clampSidebarWidth = (w: number) => Math.min(440, Math.max(200, Math.round(w)))
  const onResizePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    const startX = e.clientX
    const startW = sidebarWidthRef.current
    const move = (ev: PointerEvent) =>
      setSidebarWidth(Math.min(440, Math.max(0, startW + ev.clientX - startX)))
    const teardown = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      dragCleanupRef.current = null
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    const up = () => {
      teardown()
      setWidthDragging(false)
      if (sidebarWidthRef.current < 140) {
        // Dragged past the minimum: collapse the sidebar (ribbon reopens it).
        onSetDesktopCollapsed(true)
        setSidebarWidth(256)
      } else {
        persistSidebarWidth(clampSidebarWidth(sidebarWidthRef.current))
      }
    }
    dragCleanupRef.current = teardown
    setWidthDragging(true)
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  const onResizeKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 32 : 16
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const next = clampSidebarWidth(
        sidebarWidthRef.current + (e.key === 'ArrowRight' ? step : -step),
      )
      setSidebarWidth(next)
      persistSidebarWidth(next)
    } else if (e.key === 'Home') {
      e.preventDefault()
      setSidebarWidth(256)
      persistSidebarWidth(256)
    }
  }
  const [backupInputKey] = useState(0)
  void backupInputKey

  const pages = workspace.pages.filter((p) => !p.databaseId && !p.archived)
  const roots = pages.filter((p) => !p.parentId)
  const rootDbs = workspace.databases.filter((d) => !d.parentId)
  const favorites = pages.filter((p) => p.favorite)
  const archivedCount = workspace.pages.filter((p) => p.archived).length

  const childrenOfPage = (id: string) => pages.filter((p) => p.parentId === id)
  const dbsOfPage = (id: string) => workspace.databases.filter((d) => d.parentId === id)
  const hasChildren = (id: string) => childrenOfPage(id).length > 0 || dbsOfPage(id).length > 0

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const goPage = (id: string) => {
    navigate(`#/page/${id}`)
    onCloseMobile()
  }
  const goDb = (id: string) => {
    navigate(`#/db/${id}`)
    onCloseMobile()
  }

  const renderPageNode = (page: Page, depth: number): React.ReactNode => {
    const isExpanded = expanded.has(page.id)
    const active = route.name === 'page' && route.id === page.id
    return (
      <div key={page.id}>
        <div
          data-context-kind="page"
          data-context-id={page.id}
          className={cn(
            'group flex items-center rounded-md pr-1',
            active ? 'bg-accent' : 'hover:bg-accent/70',
          )}
          style={{ paddingLeft: `${depth * 14}px` }}
        >
          <button
            type="button"
            aria-label={isExpanded ? `Collapse ${page.title || 'Untitled'}` : `Expand ${page.title || 'Untitled'}`}
            className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-accent"
            onClick={() => toggle(page.id)}
          >
            {hasChildren(page.id) ? (
              isExpanded ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />
            ) : (
              <span className="block size-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => goPage(page.id)}
            aria-current={active || undefined}
            className="flex min-w-0 flex-1 items-center gap-1.5 px-1 py-1.5 text-left text-sm"
          >
            <span className="shrink-0">{page.icon}</span>
            <span className={cn('truncate', active && 'font-medium', !page.title && 'text-muted-foreground')}>
              {page.title || 'Untitled'}
            </span>
          </button>
          <button
            type="button"
            aria-label={`Add sub-page to ${page.title || 'Untitled'}`}
            title="Add sub-page"
            className="shrink-0 rounded p-0.5 text-muted-foreground opacity-0 hover:bg-accent group-hover:opacity-100"
            onClick={() => {
              const child = workspace.createPage({ parentId: page.id })
              goPage(child.id)
            }}
          >
            <Plus className="size-4" />
          </button>
        </div>
        {isExpanded && (
          <div>
            {dbsOfPage(page.id).map((db) => renderDbNode(db, depth + 1))}
            {childrenOfPage(page.id).map((c) => renderPageNode(c, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  const renderDbNode = (db: WorkspaceDatabase, depth: number): React.ReactNode => {
    const active = route.name === 'db' && route.id === db.id
    return (
      <div
        key={db.id}
        data-context-kind="database"
        data-context-id={db.id}
        className={cn(
          'group flex items-center rounded-md pr-1',
          active ? 'bg-accent' : 'hover:bg-accent/70',
        )}
        style={{ paddingLeft: `${depth * 14 + 18}px` }}
      >
        <button
          type="button"
          onClick={() => goDb(db.id)}
          aria-current={active || undefined}
          className="flex min-w-0 flex-1 items-center gap-1.5 px-1 py-1.5 text-left text-sm"
        >
          <span className="shrink-0">{db.icon}</span>
          <span className={cn('truncate', active && 'font-medium')}>{db.title || 'Untitled database'}</span>
          <Database className="ml-auto size-3.5 shrink-0 text-muted-foreground" />
        </button>
        <button
          type="button"
          aria-label={`Add row to ${db.title}`}
          title="Add row"
          className="shrink-0 rounded p-0.5 text-muted-foreground opacity-0 hover:bg-accent group-hover:opacity-100"
          onClick={() => {
            const row = workspace.addRow(db.id, {})
            goPage(row.id)
          }}
        >
          <Plus className="size-4" />
        </button>
      </div>
    )
  }

  return (
    <>
    <aside
      data-testid="sidebar"
      style={{ width: autoHidden ? 0 : sidebarWidth } as CSSProperties}
      inert={autoHidden || (!isDesktop && !mobileOpen)}
      className={cn(
        'text-sidebar-foreground fixed inset-y-0 left-0 z-40 flex max-w-[85vw] shrink-0 flex-col overflow-hidden border-r bg-background shadow-xl duration-200 lg:relative lg:max-w-none lg:translate-x-0 lg:border-r-0 lg:bg-transparent lg:shadow-none',
        widthDragging ? '[transition:none]' : 'transition-[transform,width,opacity]',
        autoHidden && 'pointer-events-none opacity-0',
        mobileOpen ? 'translate-x-0' : '-translate-x-full',
      )}
    >
      {/* Workspace header */}
      <div className="flex items-center gap-2 px-3 pt-3 pb-1">
        <img src="/icon.svg" alt="" className="size-7 rounded-lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] leading-tight font-semibold">{workspace.settings.workspaceName || 'Typery'}</p>
        </div>
        {isDesktop && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="shrink-0 text-muted-foreground"
            onClick={onToggleDesktop}
          >
            <PanelLeftClose />
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Create new" title="Create new">
              <Plus />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            <DropdownMenuItem
              onSelect={() => {
                const np = workspace.createPage()
                goPage(np.id)
              }}
            >
              <FilePlus2 /> New page
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                const db = workspace.createDatabase()
                goDb(db.id)
              }}
            >
              <Database /> New database
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                const db =
                  workspace.tasksDatabase ?? workspace.createDatabase({ preset: 'tasks' })
                const due = db.schema.find((s) => s.type === 'date')
                const row = workspace.addRow(
                  db.id,
                  due ? { [due.id]: dateKey() } : {},
                )
                goPage(row.id)
              }}
            >
              <Check /> New task
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                const d = workspace.createPage({ kind: 'drawing' })
                goPage(d.id)
              }}
            >
              <PenTool /> New drawing
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>


      </div>

      <div className="px-2 pt-2">
        <button
          type="button"
          onClick={onOpenPalette}
          className="flex w-full items-center gap-2 rounded-md border bg-background/60 px-2.5 py-2 text-sm text-muted-foreground hover:bg-accent"
        >
          <Search className="size-4" />
          <span className="flex-1 text-left">Search…</span>
          <kbd className="rounded border px-1 py-px font-mono text-[10px]">Ctrl K</kbd>
        </button>
      </div>

      <div className="hidden">
        <input
          id="typery-backup-input"
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-label="Import backup JSON"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) onImportBackup(f)
            e.target.value = ''
          }}
        />
        <input
          id="typery-markdown-input"
          type="file"
          accept=".md,.markdown,.txt,text/markdown"
          multiple
          className="hidden"
          aria-label="Import markdown files"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) onImportMarkdown(e.target.files)
            e.target.value = ''
          }}
        />
      </div>

      <ScrollArea className="mt-2 min-h-0 flex-1">
        <nav className="space-y-4 px-2 pb-3" aria-label="Workspace">
          <div className="space-y-0.5">
            <NavRow active={route.name === 'dashboard'} onClick={() => { navigate('#/dashboard'); onCloseMobile() }} icon={<Home className="size-4" />} label="Dashboard" />
            <NavRow active={route.name === 'calendar'} onClick={() => { navigate('#/calendar'); onCloseMobile() }} icon={<CalendarDays className="size-4" />} label="Calendar" />
            <NavRow active={route.name === 'habits'} onClick={() => { navigate('#/habits'); onCloseMobile() }} icon={<Flame className="size-4" />} label="Habits" />
            <NavRow active={route.name === 'trash'} onClick={() => { navigate('#/trash'); onCloseMobile() }} icon={<Trash2 className="size-4" />} label={`Trash${archivedCount ? ` · ${archivedCount}` : ''}`} />
          </div>

          {favorites.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Favorites</p>
              <div className="space-y-0.5">
                {favorites.map((p) => (
                  <NavRow key={p.id} active={route.name === 'page' && route.id === p.id} onClick={() => goPage(p.id)} icon={<span>{p.icon}</span>} label={p.title || 'Untitled'} contextKind="page" contextId={p.id} />
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="flex items-center px-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              Private
              <Star className="ml-1 size-3" aria-hidden />
            </p>
            <div className="space-y-0.5">
              {rootDbs.map((db) => renderDbNode(db, 0))}
              {roots.map((p) => renderPageNode(p, 0))}
              {roots.length === 0 && rootDbs.length === 0 && (
                <p className="px-2 py-4 text-sm text-muted-foreground">No pages yet.</p>
              )}
            </div>
            <div className="mt-2 flex gap-1 px-1">
              <Button
                variant="ghost"
                size="sm"
                className="flex-1 justify-start text-muted-foreground"
                onClick={() => {
                  const d = workspace.createPage({ kind: 'drawing' })
                  goPage(d.id)
                }}
              >
                <Plus className="size-4" /> Drawing
              </Button>
            </div>
          </div>
        </nav>
      </ScrollArea>


      {/* Footer: settings · dark mode */}
      <div className="flex shrink-0 items-center gap-1 border-t border-border/60 px-2 py-2">

        <Button
          variant="ghost"
          size="sm"
          className="flex-1 justify-start"
          aria-label="Settings"
          onClick={() => setSettingsOpen(true)}
        >
          <Settings /> Settings
        </Button>

        <Button
          variant="ghost"
          size="icon-sm"
          className="ml-auto shrink-0"
          aria-label="Toggle dark mode"
          aria-pressed={resolvedTheme === 'dark'}
          title={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          onClick={() => onThemeChange(resolvedTheme === 'dark' ? 'light' : 'dark')}
        >
          {resolvedTheme === 'dark' ? <Sun /> : <Moon />}
        </Button>
      </div>

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        themeSetting={themeSetting}
        onThemeChange={onThemeChange}
        workspace={workspace}
        onExportBackup={onExportBackup}
        onExportZip={onExportZip}
        onPasteFromClipboard={onPasteFromClipboard}
      />

      {/* Resize handle (desktop) */}
      <hr
        aria-orientation="vertical"
        aria-label="Resize sidebar"
        aria-valuenow={sidebarWidth}
        aria-valuemin={200}
        aria-valuemax={440}
        tabIndex={0}
        title="Drag to resize · double-click to reset"
        onPointerDown={onResizePointerDown}
        onKeyDown={onResizeKeyDown}
        onDoubleClick={() => {
          setSidebarWidth(256)
          persistSidebarWidth(256)
        }}
        className="absolute inset-y-0 right-0 z-20 m-0 hidden h-auto w-2 cursor-col-resize touch-none border-0 bg-transparent outline-none hover:bg-primary/25 focus-visible:bg-primary/40 lg:block"
      />
    </aside>

      {/* Ribbon tab: the one sidebar toggle (collapse/expand, mobile drawer). */}
      <div className="relative z-50 w-0 shrink-0" aria-hidden={false}>
        {(!isDesktop || collapsed) && (
        <button
          type="button"
          aria-label={isDesktop ? (collapsed ? 'Expand sidebar' : 'Collapse sidebar') : 'Toggle sidebar'}
          aria-expanded={isDesktop ? !collapsed : mobileOpen}
          title={isDesktop ? (collapsed ? 'Expand sidebar' : 'Collapse sidebar') : 'Toggle sidebar'}
          onClick={() => (isDesktop ? onToggleDesktop() : onToggleMobile())}
          style={{
            backgroundImage:
              'repeating-linear-gradient(45deg, transparent 0px, transparent 4px, color-mix(in oklch, var(--foreground) 22%, transparent) 4px, color-mix(in oklch, var(--foreground) 22%, transparent) 6px)',
          }}
          className={cn(
            'absolute bottom-24 flex h-14 w-4 flex-col items-center justify-center rounded-r-lg bg-card text-foreground shadow-md ring-1 ring-border transition-colors hover:bg-accent',
            isDesktop && !collapsed ? '-left-4' : 'left-0',
          )}
        >
          {isDesktop ? (
            collapsed ? <ChevronRight className="size-3.5" /> : <ChevronLeft className="size-3.5" />
          ) : mobileOpen ? (
            <ChevronLeft className="size-3.5" />
          ) : (
            <ChevronRight className="size-3.5" />
          )}
        </button>
        )}
      </div>
    </>
  )
}
