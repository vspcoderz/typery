import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Toaster, toast } from 'sonner'
import { Analytics } from '@vercel/analytics/react'
import {
  Check,
  ChevronDown,
  Copy,
  Database,
  FileDown,
  FilePlus2,
  PanelRight,
  Pin,
  PenTool,
  PinOff,
  Plus,
  Search,
  Trash2,
} from '@/lib/icons'
import { AppSidebar, type Route } from '@/components/AppSidebar'
import { CommandPalette } from '@/components/CommandPalette'
import { AppContextMenu } from '@/components/ContextMenu'
import { DashboardPanel } from '@/components/DashboardPanel'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useTheme } from '@/hooks/useTheme'
import { useWorkspace } from '@/hooks/useWorkspace'
import { dateKey } from '@/lib/productivity'
import { isStandalonePwa, trackEvent } from '@/lib/analytics'
import * as legacyIo from '@/lib/io'
import {
  exportBackupV2,
  exportPageMarkdown,
  exportWorkspaceZip,
  parseAnyBackupFile,
} from '@/lib/workspaceIo'
import { DatabaseView } from '@/views/DatabaseView'
import { PageView } from '@/views/PageView'
import { DashboardView } from '@/views/DashboardView'
import { CalendarPage } from '@/views/CalendarPage'
import { HabitsPage } from '@/views/HabitsPage'
import { NotFoundPage } from '@/views/NotFoundPage'
import { cn } from '@/lib/utils'

const LAST_ROUTE_KEY = 'typery.lastRoute.v2'

function parseHash(hash: string): Route | null {
  if (hash === '#/dashboard' || hash === '' || hash === '#') return { name: 'dashboard' }
  if (hash === '#/calendar') return { name: 'calendar' }
  if (hash.startsWith('#/') && !/^#\/(dashboard|calendar|habits|trash|page\/|db\/)/.test(hash))
    return { name: 'notfound' }
  if (hash === '#/habits') return { name: 'habits' }
  if (hash === '#/trash') return { name: 'trash' }
  const page = hash.match(/^#\/page\/(.+)$/)
  if (page?.[1]) return { name: 'page', id: decodeURIComponent(page[1]) }
  const db = hash.match(/^#\/db\/(.+)$/)
  if (db?.[1]) return { name: 'db', id: decodeURIComponent(db[1]) }
  return null
}

function initialRoute(): Route {
  const fromHash = parseHash(window.location.hash)
  if (fromHash) return fromHash
  try {
    const saved = localStorage.getItem(LAST_ROUTE_KEY)
    if (saved) {
      const r = parseHash(saved)
      if (r) return r
    }
  } catch {
    /* ignore */
  }
  return { name: 'dashboard' }
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback
}

export default function App() {
  const { setting: themeSetting, resolved: resolvedTheme, setTheme } = useTheme()
  const workspace = useWorkspace()
  const [route, setRoute] = useState<Route>(initialRoute)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [panelOpen, setPanelOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('typery.dashboardPanel.v1') !== '0'
    } catch {
      return true
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('typery.dashboardPanel.v1', panelOpen ? '1' : '0')
    } catch {
      /* ignore */
    }
  }, [panelOpen])
  const [confirm, setConfirm] = useState<{
    title: string
    description: string
    actionLabel: string
    onConfirm: () => void
  } | null>(null)

  const navigate = useCallback((hash: string) => {
    if (window.location.hash === hash) {
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    } else {
      window.location.hash = hash
    }
  }, [])

  useEffect(() => {
    document.getElementById('app-loader')?.remove()
  }, [])

  useEffect(() => {
    const onHash = () => {
      const r = parseHash(window.location.hash)
      if (r) {
        setRoute(r)
        try {
          localStorage.setItem(LAST_ROUTE_KEY, window.location.hash || '#/dashboard')
        } catch {
          /* ignore */
        }
      }
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // Sidebar collapse: persisted user pref (small-screen drawer state is separate).
  const [userCollapsed, setUserCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('typery.sidebarCollapsed.v1') === '1'
    } catch {
      return false
    }
  })
  const sidebarCollapsed = userCollapsed
  const persistUserCollapsed = useCallback((v: boolean) => {
    setUserCollapsed(v)
    try {
      localStorage.setItem('typery.sidebarCollapsed.v1', v ? '1' : '0')
    } catch {
      /* ignore */
    }
  }, [])
  const toggleSidebarDesktop = useCallback(() => {
    persistUserCollapsed(!userCollapsed)
  }, [userCollapsed, persistUserCollapsed])

  // Product analytics: route views (names only) and PWA installs.
  const lastRouteRef = useRef<string | null>(null)
  useEffect(() => {
    if (lastRouteRef.current === route.name) return
    lastRouteRef.current = route.name
    trackEvent('route_view', { route: route.name })
  }, [route])
  useEffect(() => {
    const onInstalled = () => trackEvent('pwa_installed')
    window.addEventListener('appinstalled', onInstalled)
    if (isStandalonePwa()) trackEvent('route_view', { route: 'pwa' })
    return () => window.removeEventListener('appinstalled', onInstalled)
  }, [])

  // Track recently opened pages for the command palette.
  useEffect(() => {
    if (route.name !== 'page') return
    try {
      const raw = localStorage.getItem('typery.recentPages.v1')
      const parsed = raw ? (JSON.parse(raw) as unknown) : []
      const ids = Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === 'string')
        : []
      const next = [route.id, ...ids.filter((id) => id !== route.id)].slice(0, 8)
      localStorage.setItem('typery.recentPages.v1', JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }, [route])

  // Keyboard: Ctrl/Cmd+K palette, Alt+N new page
  const workspaceRef = useRef(workspace)
  workspaceRef.current = workspace
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target instanceof HTMLElement ? e.target : null
      const inEditor = el?.isContentEditable === true
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        // Inside the block editor Ctrl+K belongs to BlockNote's link tool.
        if (inEditor) return
        e.preventDefault()
        setPaletteOpen((v) => !v)
      } else if (e.altKey && e.key.toLowerCase() === 'n') {
        // Never hijack Alt+N while the user is typing in a field.
        if (inEditor || el?.closest('input, textarea, select')) return
        e.preventDefault()
        const p = workspaceRef.current.createPage()
        navigate(`#/page/${p.id}`)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])

  const page =
    route.name === 'page'
      ? workspace.pages.find((p) => p.id === route.id) ?? null
      : null
  const database =
    route.name === 'db'
      ? workspace.databases.find((d) => d.id === route.id) ?? null
      : null

  // Keep the document title (browser tab, history, screen readers) in sync.
  useEffect(() => {
    const base = 'Typery'
    let title = base
    if (route.name === 'dashboard') title = `Dashboard · ${base}`
    else if (route.name === 'calendar') title = `Calendar · ${base}`
    else if (route.name === 'habits') title = `Habits · ${base}`
    else if (route.name === 'trash') title = `Trash · ${base}`
    else if (route.name === 'notfound') title = `Not found · ${base}`
    else if (route.name === 'db') title = `${database?.title || 'Database'} · ${base}`
    else if (route.name === 'page') title = `${page?.title || 'Untitled'} · ${base}`
    document.title = title
  }, [route, page, database])

  const breadcrumbs = useMemo(() => {
    const crumbs: { label: string; hash: string }[] = []
    if (route.name === 'dashboard') crumbs.push({ label: 'Dashboard', hash: '#/dashboard' })
    else if (route.name === 'calendar') crumbs.push({ label: 'Calendar', hash: '#/calendar' })
    else if (route.name === 'habits') crumbs.push({ label: 'Habits', hash: '#/habits' })
    else if (route.name === 'trash') crumbs.push({ label: 'Trash', hash: '#/trash' })
    else if (route.name === 'notfound') crumbs.push({ label: '404', hash: window.location.hash })
    else if (route.name === 'db' && database)
      crumbs.push({ label: `${database.icon} ${database.title || 'Untitled database'}`, hash: `#/db/${database.id}` })
    else if (page) {
      const chain: typeof page[] = []
      let cur: typeof page | undefined = page
      const seen = new Set<string>()
      while (cur?.parentId && !seen.has(cur.id)) {
        seen.add(cur.id)
        const parentId: string = cur.parentId
        const parent: typeof page | undefined = workspace.pages.find((p) => p.id === parentId)
        if (!parent) break
        chain.unshift(parent)
        cur = parent
      }
      for (const c of chain) crumbs.push({ label: `${c.icon} ${c.title || 'Untitled'}`, hash: `#/page/${c.id}` })
      crumbs.push({ label: `${page.icon} ${page.title || 'Untitled'}`, hash: `#/page/${page.id}` })
    }
    return crumbs
  }, [route, page, database, workspace.pages])


  async function handleImportBackup(file: File) {
    try {
      const parsed = await parseAnyBackupFile(file)
      if (parsed.kind === 'v2') {
        const { added, updated } = workspace.importBackup(parsed.data)
        trackEvent('backup_imported')
        toast.success(`Imported ${added + updated} pages (${added} new, ${updated} updated).`)
        navigate('#/dashboard')
      } else {
        if (parsed.notes.length === 0) {
          toast.warning('That backup contains no notes.')
          return
        }
        const migrated = workspace.importLegacyNotes(parsed.notes)
        trackEvent('backup_imported')
        toast.success(`Imported ${migrated.length} legacy notes as pages.`)
        if (migrated[0]) navigate(`#/page/${migrated[0].id}`)
      }
    } catch (err) {
      toast.error(errorMessage(err, 'Import failed.'))
    }
  }

  async function handleImportMarkdown(files: FileList) {
    try {
      const notes = await legacyIo.notesFromMarkdownFiles(Array.from(files))
      if (notes.length === 0) {
        toast.warning('No markdown files found in that selection.')
        return
      }
      const migrated = workspace.importLegacyNotes(notes)
      toast.success(`Imported ${migrated.length} markdown pages.`)
      if (migrated[0]) navigate(`#/page/${migrated[0].id}`)
    } catch (err) {
      toast.error(errorMessage(err, 'Import failed.'))
    }
  }

  async function handlePasteFromClipboard() {
    try {
      const text = await legacyIo.readClipboard()
      if (!text.trim()) {
        toast.warning('Clipboard is empty.')
        return
      }
      const note = legacyIo.noteFromMarkdown(text, 'clipboard.md')
      const migrated = workspace.importLegacyNotes([note])
      toast.success('Created a page from the clipboard.')
      if (migrated[0]) navigate(`#/page/${migrated[0].id}`)
    } catch {
      toast.error('Clipboard access denied — allow clipboard permission and try again.')
    }
  }

  function handleExportBackup() {
    exportBackupV2(workspace.pages, workspace.databases, workspace.productivity, workspace.settings)
    trackEvent('backup_exported')
    toast.success('Backup downloaded.')
  }

  async function handleExportZip() {
    try {
      await exportWorkspaceZip(workspace.pages, workspace.databases, workspace.productivity, workspace.settings)
      toast.success('Workspace downloaded as a zip.')
    } catch (err) {
      toast.error(errorMessage(err, 'Zip export failed.'))
    }
  }

  function handleExportPage() {
    if (!page) return
    exportPageMarkdown(page)
    toast.success('Markdown file downloaded.')
  }

  function handleDuplicatePage() {
    if (!page) return
    const copy = workspace.duplicatePage(page.id)
    if (copy) {
      toast.success(`Duplicated as “${copy.title}”.`)
      navigate(`#/page/${copy.id}`)
    }
  }

  const dark = resolvedTheme === 'dark'

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-muted p-1 text-foreground sm:p-1.5 lg:py-2 lg:pr-2 lg:pl-[2px]">
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
        />
      )}

      <AppSidebar
        workspace={workspace}
        route={route}
        navigate={navigate}
        onOpenPalette={() => setPaletteOpen(true)}
        themeSetting={themeSetting}
        resolvedTheme={resolvedTheme}
        collapsed={sidebarCollapsed}
        onToggleDesktop={toggleSidebarDesktop}
        onSetDesktopCollapsed={(v) => persistUserCollapsed(v)}
        onToggleMobile={() => setSidebarOpen((v) => !v)}
        onThemeChange={setTheme}
        onImportBackup={handleImportBackup}
        onImportMarkdown={handleImportMarkdown}
        onExportBackup={handleExportBackup}
        onExportZip={handleExportZip}
        onPasteFromClipboard={handlePasteFromClipboard}
        mobileOpen={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <header className="flex h-8 shrink-0 items-center gap-1 px-3">
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-sm">
            {breadcrumbs.map((c, i) => (
              <span key={c.hash} className="flex min-w-0 items-center gap-1">
                {i > 0 && <span className="text-muted-foreground">/</span>}
                <button
                  type="button"
                  onClick={() => navigate(c.hash)}
                  className={cn(
                    'max-w-48 truncate rounded px-1 py-0.5 hover:bg-accent sm:max-w-72',
                    i === breadcrumbs.length - 1 && 'font-medium',
                  )}
                >
                  {c.label}
                </button>
              </span>
            ))}
          </nav>

          <span className="ml-auto flex items-center gap-0.5 sm:gap-1">
            <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setPaletteOpen(true)}>
              <Search /> <span className="hidden sm:inline">Search</span>
              <kbd className="ml-1 hidden rounded border px-1 font-mono text-[10px] md:inline">Ctrl K</kbd>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" aria-label="New page options">
                  <Plus /> <span className="hidden sm:inline">New page</span>
                  <ChevronDown className="size-3.5 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem
                  onSelect={() => {
                    const p = workspace.createPage()
                    navigate(`#/page/${p.id}`)
                  }}
                >
                  <FilePlus2 /> New page
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    const db = workspace.createDatabase()
                    navigate(`#/db/${db.id}`)
                  }}
                >
                  <Database /> New database
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    const db =
                      workspace.tasksDatabase ?? workspace.createDatabase({ preset: 'tasks' })
                    const due = db.schema.find((s) => s.type === 'date')
                    const row = workspace.addRow(db.id, due ? { [due.id]: dateKey() } : {})
                    navigate(`#/page/${row.id}`)
                  }}
                >
                  <Check /> New task
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    const d = workspace.createPage({ kind: 'drawing' })
                    navigate(`#/page/${d.id}`)
                  }}
                >
                  <PenTool /> New drawing
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {route.name !== 'dashboard' && (
              <Button
                variant="ghost"
                size="icon-sm"
                className="hidden lg:inline-flex"
                aria-label="Toggle dashboard panel"
                aria-pressed={panelOpen}
                title="Toggle dashboard panel"
                onClick={() => setPanelOpen((v) => !v)}
              >
                <PanelRight />
              </Button>
            )}
            {page && !page.archived && (
              <>
                <Button variant="ghost" size="icon-sm" aria-label={page.favorite ? 'Remove from favorites' : 'Add to favorites'} title={page.favorite ? 'Unfavorite' : 'Favorite'} onClick={() => workspace.updatePage(page.id, { favorite: !page.favorite })}>
                  {page.favorite ? <PinOff /> : <Pin />}
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label="Duplicate page" title="Duplicate page" onClick={handleDuplicatePage}>
                  <Copy />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label="Export page as markdown" title="Export as .md" onClick={handleExportPage}>
                  <FileDown />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Move page to trash"
                  title="Move to trash"
                  className="text-destructive hover:text-destructive"
                  onClick={() =>
                    setConfirm({
                      title: 'Move this page to trash?',
                      description: `“${page.title || 'Untitled'}” will be moved to Trash. You can restore it from Trash anytime.`,
                      actionLabel: 'Move to trash',
                      onConfirm: () => {
                        workspace.archivePage(page.id)
                        navigate('#/dashboard')
                        toast.success('Moved to trash.')
                      },
                    })
                  }
                >
                  <Trash2 />
                </Button>
              </>
            )}
            {database && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Delete database"
                title="Delete database"
                className="text-destructive hover:text-destructive"
                onClick={() =>
                  setConfirm({
                    title: 'Delete this database?',
                    description: `“${database.title || 'Untitled database'}” and all its rows will be permanently deleted. Export a backup first if unsure.`,
                    actionLabel: 'Delete',
                    onConfirm: () => {
                      workspace.deleteDatabase(database.id)
                      navigate('#/dashboard')
                      toast.success('Database deleted.')
                    },
                  })
                }
              >
                <Trash2 />
              </Button>
            )}
          </span>
        </header>

        <div className="flex min-h-0 flex-1 gap-2">
          <main className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-lg bg-background shadow-sm ring-1 ring-border/50">
        {route.name === 'dashboard' && <DashboardView workspace={workspace} navigate={navigate} />}
        {route.name === 'calendar' && <CalendarPage workspace={workspace} navigate={navigate} />}
        {route.name === 'habits' && <HabitsPage workspace={workspace} />}
        {route.name === 'db' && database && (
          <DatabaseView key={database.id} workspace={workspace} databaseId={database.id} navigate={navigate} />
        )}
        {route.name === 'notfound' && (
          <NotFoundPage onPrimary={() => navigate('#/dashboard')} />
        )}
        {route.name === 'db' && !database && (
          <NotFoundPage
            title="Database not found"
            description="It may have been deleted. Create a new one from the sidebar."
            primaryLabel="Go to Dashboard"
            onPrimary={() => navigate('#/dashboard')}
          />
        )}
        {route.name === 'page' && page && !page.archived && (
          <PageView key={page.id} workspace={workspace} page={page} dark={dark} navigate={navigate} />
        )}
        {route.name === 'page' && (!page || page.archived) && (
          <NotFoundPage
            title={page?.archived ? 'Page in Trash' : 'Page not found'}
            description={
              page?.archived
                ? 'This page is in Trash. Restore it there to open it again.'
                : 'It may have been deleted, or the link is wrong.'
            }
            primaryLabel={page?.archived ? 'Go to Trash' : 'Go to Dashboard'}
            onPrimary={() => navigate(page?.archived ? '#/trash' : '#/dashboard')}
          />
        )}
        {route.name === 'trash' && (
          <TrashView workspace={workspace} navigate={navigate} onConfirm={setConfirm} />
        )}
          </main>

          {route.name !== 'dashboard' && panelOpen && (
            <DashboardPanel
              workspace={workspace}
              navigate={navigate}
              onClose={() => setPanelOpen(false)}
            />
          )}
        </div>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} workspace={workspace} navigate={navigate} />

      <AlertDialog open={confirm !== null} onOpenChange={(open) => { if (!open) setConfirm(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                confirm?.onConfirm()
                setConfirm(null)
              }}
            >
              {confirm?.actionLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AppContextMenu workspace={workspace} navigate={navigate} />

      <Analytics />
      <Toaster theme={resolvedTheme} position="bottom-right" closeButton />
    </div>
  )
}

function TrashView({
  workspace,
  navigate,
  onConfirm,
}: {
  workspace: ReturnType<typeof useWorkspace>
  navigate: (hash: string) => void
  onConfirm: (c: { title: string; description: string; actionLabel: string; onConfirm: () => void }) => void
}) {
  const archived = workspace.pages.filter((p) => p.archived)
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-8">
        <h1 className="text-3xl font-bold tracking-tight">Trash</h1>
        <p className="mt-1 text-sm text-muted-foreground">Archived pages and rows live here until permanently deleted.</p>
        <div className="mt-5 space-y-2">
          {archived.length === 0 && (
            <p className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
              Trash is empty.
            </p>
          )}
          {archived.map((p) => (
            <div key={p.id} data-testid="trash-item" data-context-kind="page" data-context-id={p.id} className="flex items-center gap-2 rounded-lg border px-3 py-2.5">
              <span>{p.icon}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{p.title || 'Untitled'}</span>
              <Button size="sm" variant="outline" onClick={() => { workspace.restorePage(p.id); toast.success('Restored.') }}>
                Restore
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                aria-label={`Delete permanently ${p.title || 'Untitled'}`}
                onClick={() =>
                  onConfirm({
                    title: 'Delete permanently?',
                    description: `“${p.title || 'Untitled'}” and its sub-pages will be permanently removed. This cannot be undone.`,
                    actionLabel: 'Delete permanently',
                    onConfirm: () => {
                      workspace.deletePagePermanent(p.id)
                      toast.success('Deleted permanently.')
                    },
                  })
                }
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
        <Button variant="link" className="mt-3 px-0" onClick={() => navigate('#/dashboard')}>
          ← Back to Dashboard
        </Button>
      </div>
    </div>
  )
}
