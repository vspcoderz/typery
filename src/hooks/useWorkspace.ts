import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { BlockNoteEditor } from '@blocknote/core'
import { typerySchema } from '@/components/blocks/customBlocks'
import { loadNotes } from '@/lib/storage'
import { migrateLegacyNotes } from '@/lib/migration'
import { seedWorkspace } from '@/lib/seedWorkspace'
import {
  appendPageSnapshot,
  loadDatabases,
  loadPageSnapshots,
  loadPages,
  loadProductivity,
  loadWorkspaceSettings,
  mergeBackupV2,
  prunePageSnapshots,
  saveDatabases,
  savePageSnapshots,
  savePages,
  saveProductivity,
  saveWorkspaceSettings,
  snapshotsForPage,
} from '@/lib/workspaceStorage'
import type { PageSnapshot } from '@/lib/workspaceTypes'
import { makeProperty, makeView, emptyBlocks } from '@/lib/database'
import type {
  BackupV2,
  CalendarEvent,
  CellValue,
  CustomWidget,
  Database,
  DbView,
  FocusSession,
  Goal,
  Habit,
  Page,
  Productivity,
  PropertyDef,
  PropertyType,
  WidgetSize,
  WorkspaceSettings,
} from '@/lib/workspaceTypes'
import type { Note } from '@/lib/types'
import { uid } from '@/lib/utils'
import { trackEvent } from '@/lib/analytics'

function markdownToBlocks(markdown: string): unknown[] {
  try {
    const editor = BlockNoteEditor.create({ schema: typerySchema, headless: true } as never)
    const blocks = (editor as unknown as { tryParseMarkdownToBlocks: (m: string) => unknown[] }).tryParseMarkdownToBlocks(markdown)
    ;(editor as unknown as { destroy?: () => void }).destroy?.()
    return Array.isArray(blocks) ? (blocks as unknown[]) : []
  } catch {
    return []
  }
}

interface InitialState {
  pages: Page[]
  databases: Database[]
  productivity: Productivity
  settings: WorkspaceSettings
}

function initialState(): InitialState {
  const settings = loadWorkspaceSettings()
  const storedPages = loadPages()
  if (storedPages && storedPages.length > 0) {
    return {
      pages: storedPages,
      databases: loadDatabases(),
      productivity: loadProductivity(),
      settings,
    }
  }
  const legacy = loadNotes()
  if (legacy.length > 0) {
    const pages = migrateLegacyNotes(legacy, markdownToBlocks)
    // Preserve legacy settings theme via useTheme (v1 key) — workspace settings are separate.
    return { pages, databases: [], productivity: seedWorkspace().productivity, settings }
  }
  const seed = seedWorkspace()
  return { pages: seed.pages, databases: seed.databases, productivity: seed.productivity, settings: seed.settings }
}

export interface CreatePageInput {
  title?: string
  parentId?: string | null
  kind?: 'page' | 'drawing'
  databaseId?: string | null
  properties?: Record<string, CellValue>
}

export function useWorkspace() {
  const [initial] = useState<InitialState>(initialState)
  const [pages, setPages] = useState<Page[]>(initial.pages)
  const [databases, setDatabases] = useState<Database[]>(initial.databases)
  const [productivity, setProductivity] = useState<Productivity>(initial.productivity)
  const [settings, setSettings] = useState<WorkspaceSettings>(initial.settings)
  const [snapshots, setSnapshots] = useState<PageSnapshot[]>(() =>
    prunePageSnapshots(loadPageSnapshots()),
  )

  const pagesRef = useRef(pages)
  pagesRef.current = pages
  const productivityRef = useRef(productivity)
  productivityRef.current = productivity
  const quotaWarned = useRef(false)
  const lastSnapshotRef = useRef<Map<string, number> | null>(null)

  const warnQuota = useCallback((ok: boolean) => {
    if (!ok && !quotaWarned.current) {
      quotaWarned.current = true
      toast.error('Could not save — browser storage may be full. Export a backup to be safe.')
    }
    if (ok) quotaWarned.current = false
  }, [])

  useEffect(() => {
    const t = setTimeout(() => warnQuota(savePages(pages)), 250)
    return () => clearTimeout(t)
  }, [pages, warnQuota])

  useEffect(() => {
    const t = setTimeout(() => warnQuota(saveDatabases(databases)), 250)
    return () => clearTimeout(t)
  }, [databases, warnQuota])

  useEffect(() => {
    const t = setTimeout(() => warnQuota(saveProductivity(productivity)), 250)
    return () => clearTimeout(t)
  }, [productivity, warnQuota])

  useEffect(() => {
    const t = setTimeout(() => warnQuota(saveWorkspaceSettings(settings)), 250)
    return () => clearTimeout(t)
  }, [settings, warnQuota])

  const snapshotTimes = useCallback((): Map<string, number> => {
    if (!lastSnapshotRef.current) {
      const m = new Map<string, number>()
      for (const s of loadPageSnapshots()) m.set(s.pageId, Math.max(m.get(s.pageId) ?? 0, s.savedAt))
      lastSnapshotRef.current = m
    }
    return lastSnapshotRef.current
  }, [])

  const pushSnapshot = useCallback(
    (page: Page) => {
      snapshotTimes().set(page.id, Date.now())
      setSnapshots((prev) => {
        const next = appendPageSnapshot(prev, page)
        savePageSnapshots(next)
        return next
      })
    },
    [snapshotTimes],
  )

  const updatePage = useCallback(
    (id: string, patch: Partial<Page>, options?: { snapshot?: boolean }) => {
      const current = pagesRef.current.find((p) => p.id === id)
      if (!current) return
      const next: Page = { ...current, ...patch, updatedAt: Date.now() }
      if (patch.favorite === true && !current.favorite) trackEvent('favorite_added')
      setPages((prev) => prev.map((p) => (p.id === id ? next : p)))
      const editable = patch.blocks !== undefined || patch.title !== undefined || patch.drawing !== undefined
      const last = snapshotTimes().get(id) ?? 0
      if (options?.snapshot !== false && editable && Date.now() - last > 30_000) {
        pushSnapshot(next)
      }
    },
    [pushSnapshot, snapshotTimes],
  )

  const createPage = useCallback(
    (input: CreatePageInput = {}): Page => {
      const now = Date.now()
      const page: Page = {
        id: uid(),
        title: input.title ?? '',
        icon: input.kind === 'drawing' ? '✏️' : '📄',
        cover: null,
        parentId: input.parentId ?? null,
        blocks: input.kind === 'drawing' ? [] : emptyBlocks(),
        kind: input.kind ?? 'page',
        drawing: input.kind === 'drawing' ? { elements: [] } : undefined,
        tags: [],
        favorite: false,
        archived: false,
        databaseId: input.databaseId ?? null,
        properties: input.properties ?? {},
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      }
      setPages((prev) => [...prev, page])
      trackEvent('page_created', { kind: page.kind, row: page.databaseId != null })
      return page
    },
    [],
  )

  const archivePage = useCallback((id: string) => {
    setPages((prev) => prev.map((p) => (p.id === id ? { ...p, archived: true, updatedAt: Date.now() } : p)))
  }, [])

  const restorePage = useCallback((id: string) => {
    setPages((prev) => prev.map((p) => (p.id === id ? { ...p, archived: false, updatedAt: Date.now() } : p)))
  }, [])

  const deletePagePermanent = useCallback((id: string) => {
    setPages((prev) => {
      const remove = new Set<string>([id])
      let grew = true
      while (grew) {
        grew = false
        for (const p of prev) {
          if (p.parentId && remove.has(p.parentId) && !remove.has(p.id)) {
            remove.add(p.id)
            grew = true
          }
        }
      }
      return prev.filter((p) => !remove.has(p.id))
    })
  }, [])

  const duplicatePage = useCallback(
    (id: string): Page | null => {
      const src = pagesRef.current.find((p) => p.id === id)
      if (!src) return null
      const now = Date.now()
      const copy: Page = {
        ...src,
        id: uid(),
        title: `${src.title || 'Untitled'} copy`,
        blocks: structuredClone(src.blocks),
        drawing: src.drawing ? structuredClone(src.drawing) : undefined,
        tags: [...src.tags],
        properties: { ...src.properties },
        createdAt: now,
        updatedAt: now,
      }
      setPages((prev) => [...prev, copy])
      return copy
    },
    [],
  )

  const createDatabase = useCallback(
    (input: { title?: string; parentId?: string | null; preset?: 'tasks' | 'generic' } = {}): Database => {
      const now = Date.now()
      const status = makeProperty('Status', 'status', ['Not started', 'In progress', 'Done'])
      const schema =
        input.preset === 'tasks'
          ? [
              status,
              makeProperty('Priority', 'select', ['Low', 'Medium', 'High', 'Urgent']),
              makeProperty('Due date', 'date'),
              makeProperty('Project', 'select', []),
            ]
          : [makeProperty('Name', 'text'), status]
      const board = makeView('Board', 'board')
      board.groupByPropertyId = status.id
      const db: Database = {
        id: uid(),
        title: input.title ?? 'New database',
        icon: '🗃️',
        parentId: input.parentId ?? null,
        isTasks: input.preset === 'tasks',
        schema,
        views: [makeView('Table', 'table'), board, makeView('Calendar', 'calendar')],
        createdAt: now,
        updatedAt: now,
      }
      const dateProp = db.schema.find((p) => p.type === 'date')
      if (dateProp) {
        const cal = db.views.find((v) => v.type === 'calendar')
        if (cal) cal.datePropertyId = dateProp.id
      }
      setDatabases((prev) => [...prev, db])
      trackEvent('database_created', { preset: input.preset ?? 'generic' })
      return db
    },
    [],
  )

  const updateDatabase = useCallback((id: string, patch: Partial<Database>) => {
    setDatabases((prev) =>
      prev.map((d) => (d.id === id ? { ...d, ...patch, updatedAt: Date.now() } : d)),
    )
  }, [])

  const deleteDatabase = useCallback(
    (id: string) => {
      setDatabases((prev) => prev.filter((d) => d.id !== id))
      setPages((prev) => prev.filter((p) => p.databaseId !== id))
    },
    [],
  )

  const addRow = useCallback(
    (databaseId: string, properties: Record<string, CellValue> = {}): Page => {
      const db = databases.find((d) => d.id === databaseId)
      const defaults: Record<string, CellValue> = {}
      for (const prop of db?.schema ?? []) {
        if (prop.type === 'status') defaults[prop.id] = prop.options[0] ?? null
        else if (prop.type === 'checkbox') defaults[prop.id] = false
        else if (prop.type === 'multi-select') defaults[prop.id] = []
        else defaults[prop.id] = null
      }
      if (db?.isTasks) trackEvent('task_created')
      // `title` belongs to the page, not to a database property (callers pass
      // it through the preset map); everything else is a cell value.
      const { title, ...cells } = properties
      return createPage({
        databaseId,
        title: typeof title === 'string' ? title : undefined,
        properties: { ...defaults, ...cells },
      })
    },
    [createPage, databases],
  )

  const updateCell = useCallback(
    (pageId: string, propertyId: string, value: CellValue) => {
      const pageNow = pagesRef.current.find((p) => p.id === pageId)
      if (!pageNow) return
      if (propertyId === 'title') {
        updatePage(pageId, { title: typeof value === 'string' ? value : '' })
        return
      }
      const properties = { ...pageNow.properties, [propertyId]: value }
      const patch: Partial<Page> = { properties }
      const db = databases.find((d) => d.id === pageNow.databaseId)
      const prop = db?.schema.find((s) => s.id === propertyId)
      if (prop?.type === 'status') {
        patch.completedAt = value === 'Done' ? Date.now() : null
        if (value === 'Done' && pageNow.completedAt == null) trackEvent('task_completed')
      }
      updatePage(pageId, patch)
    },
    [databases, updatePage],
  )

  const addProperty = useCallback(
    (databaseId: string, name: string, type: PropertyType, options: string[] = []) => {
      const prop = makeProperty(name, type, options)
      setDatabases((prev) =>
        prev.map((d) => (d.id === databaseId ? { ...d, schema: [...d.schema, prop] } : d)),
      )
      return prop
    },
    [],
  )

  const updateProperty = useCallback(
    (databaseId: string, propertyId: string, patch: Partial<PropertyDef>) => {
      setDatabases((prev) =>
        prev.map((d) =>
          d.id === databaseId
            ? { ...d, schema: d.schema.map((p) => (p.id === propertyId ? { ...p, ...patch } : p)) }
            : d,
        ),
      )
    },
    [],
  )

  const deleteProperty = useCallback((databaseId: string, propertyId: string) => {
    setDatabases((prev) =>
      prev.map((d) =>
        d.id === databaseId ? { ...d, schema: d.schema.filter((p) => p.id !== propertyId) } : d,
      ),
    )
    setPages((prev) =>
      prev.map((p) => {
        if (p.databaseId !== databaseId) return p
        const properties = { ...p.properties }
        delete properties[propertyId]
        return { ...p, properties }
      }),
    )
  }, [])

  const upsertView = useCallback((databaseId: string, view: DbView) => {
    setDatabases((prev) =>
      prev.map((d) => {
        if (d.id !== databaseId) return d
        const exists = d.views.some((v) => v.id === view.id)
        return {
          ...d,
          views: exists ? d.views.map((v) => (v.id === view.id ? view : v)) : [...d.views, view],
        }
      }),
    )
  }, [])

  const deleteView = useCallback((databaseId: string, viewId: string) => {
    setDatabases((prev) =>
      prev.map((d) =>
        d.id === databaseId ? { ...d, views: d.views.filter((v) => v.id !== viewId) } : d,
      ),
    )
  }, [])

  // Productivity -------------------------------------------------------------
  const upsertHabit = useCallback((habit: Habit) => {
    setProductivity((prev) => {
      const exists = prev.habits.some((h) => h.id === habit.id)
      return {
        ...prev,
        habits: exists ? prev.habits.map((h) => (h.id === habit.id ? habit : h)) : [...prev.habits, habit],
      }
    })
  }, [])

  const deleteHabit = useCallback((id: string) => {
    setProductivity((prev) => ({ ...prev, habits: prev.habits.filter((h) => h.id !== id) }))
  }, [])

  const addEvent = useCallback(
    (event: Omit<CalendarEvent, 'id' | 'createdAt'>) => {
      const full = { ...event, id: uid(), createdAt: Date.now() }
      setProductivity((prev) => ({ ...prev, events: [...prev.events, full] }))
      return full
    },
    [],
  )

  const deleteEvent = useCallback((id: string) => {
    setProductivity((prev) => ({
      ...prev,
      events: prev.events.filter((e) => e.id !== id),
    }))
  }, [])

  const toggleHabit = useCallback((habitId: string, date: string) => {
    // Read through the ref: the callbacks below intentionally keep [] deps.
    const wasDone = productivityRef.current.habits.find((h) => h.id === habitId)?.logs[date] === true
    if (!wasDone) trackEvent('habit_check')
    setProductivity((prev) => ({
      ...prev,
      habits: prev.habits.map((h) =>
        h.id === habitId ? { ...h, logs: { ...h.logs, [date]: !h.logs[date] } } : h,
      ),
    }))
  }, [])

  const addFocusSession = useCallback((session: Omit<FocusSession, 'id'>) => {
    if (session.mode === 'focus') trackEvent('focus_logged', { minutes: session.minutes })
    setProductivity((prev) => ({
      ...prev,
      focusSessions: [...prev.focusSessions, { ...session, id: uid() }],
    }))
  }, [])

  const upsertGoal = useCallback((goal: Goal) => {
    setProductivity((prev) => {
      const exists = prev.goals.some((g) => g.id === goal.id)
      return {
        ...prev,
        goals: exists ? prev.goals.map((g) => (g.id === goal.id ? goal : g)) : [...prev.goals, goal],
      }
    })
  }, [])

  const deleteGoal = useCallback((id: string) => {
    setProductivity((prev) => ({ ...prev, goals: prev.goals.filter((g) => g.id !== id) }))
  }, [])

  const setWidgets = useCallback((widgets: string[]) => {
    setProductivity((prev) => ({ ...prev, widgets }))
  }, [])

  const setWidgetOrder = useCallback((widgetOrder: string[]) => {
    setProductivity((prev) => ({ ...prev, widgetOrder }))
  }, [])

  const setWidgetSize = useCallback(
    (id: string, size: WidgetSize) => {
      setProductivity((prev) => ({
        ...prev,
        widgetSizes: { ...prev.widgetSizes, [id]: size },
      }))
    },
    [],
  )

  const upsertCustomWidget = useCallback(
    (widget: Omit<CustomWidget, 'id'> & { id?: string }) => {
      const full: CustomWidget = {
        ...widget,
        id: widget.id ?? uid(),
      }
      if (!productivityRef.current.customWidgets.some((w) => w.id === full.id)) {
        trackEvent('widget_added', { kind: full.kind })
      }
      setProductivity((prev) => {
        const exists = prev.customWidgets.some((w) => w.id === full.id)
        return {
          ...prev,
          customWidgets: exists
            ? prev.customWidgets.map((w) => (w.id === full.id ? full : w))
            : [...prev.customWidgets, full],
        }
      })
      return full
    },
    [],
  )

  const deleteCustomWidget = useCallback((id: string) => {
    setProductivity((prev) => ({
      ...prev,
      customWidgets: prev.customWidgets.filter((w) => w.id !== id),
    }))
  }, [])

  const moveCustomWidget = useCallback((id: string, direction: 'up' | 'down') => {
    setProductivity((prev) => {
      const list = [...prev.customWidgets]
      const i = list.findIndex((w) => w.id === id)
      const j = direction === 'up' ? i - 1 : i + 1
      if (i < 0 || j < 0 || j >= list.length) return prev
      const tmp = list[i]
      list[i] = list[j] as (typeof list)[number]
      list[j] = tmp as (typeof list)[number]
      return { ...prev, customWidgets: list }
    })
  }, [])

  // History ------------------------------------------------------------------
  const historyFor = useCallback(
    (pageId: string) => snapshotsForPage(snapshots, pageId),
    [snapshots],
  )

  const snapshotNow = useCallback(
    (pageId: string) => {
      const page = pagesRef.current.find((p) => p.id === pageId)
      if (!page) return
      pushSnapshot(page)
      toast.success('Snapshot saved to history.')
    },
    [pushSnapshot],
  )

  const restoreSnapshot = useCallback(
    (snap: PageSnapshot) => {
      updatePage(snap.pageId, { title: snap.title, blocks: structuredClone(snap.blocks) }, { snapshot: false })
    },
    [updatePage],
  )

  // Import -------------------------------------------------------------------
  const importBackup = useCallback(
    (incoming: BackupV2) => {
      const merged = mergeBackupV2(pagesRef.current, databases, incoming)
      setPages(merged.pages)
      setDatabases(merged.databases)
      setProductivity((prev) => ({
        events: [...prev.events.filter((e) => !incoming.productivity.events.some((i) => i.id === e.id)), ...incoming.productivity.events],
        habits: incoming.productivity.habits.length ? incoming.productivity.habits : prev.habits,
        focusSessions: incoming.productivity.focusSessions.length
          ? [...prev.focusSessions, ...incoming.productivity.focusSessions]
          : prev.focusSessions,
        goals: incoming.productivity.goals.length ? incoming.productivity.goals : prev.goals,
        widgets: incoming.productivity.widgets.length ? incoming.productivity.widgets : prev.widgets,
        customWidgets: [
          ...prev.customWidgets.filter(
            (w) => !incoming.productivity.customWidgets.some((i) => i.id === w.id),
          ),
          ...incoming.productivity.customWidgets,
        ],
        widgetOrder:
          incoming.productivity.widgetOrder.length > 0
            ? incoming.productivity.widgetOrder
            : prev.widgetOrder,
        widgetSizes: { ...prev.widgetSizes, ...incoming.productivity.widgetSizes },
      }))
      return { added: merged.addedPages, updated: merged.updatedPages }
    },
    [databases],
  )

  const importLegacyNotes = useCallback((notes: Note[]): Page[] => {
    const migrated = migrateLegacyNotes(notes, markdownToBlocks)
    setPages((prev) => {
      const byId = new Map(prev.map((p) => [p.id, p]))
      for (const p of migrated) byId.set(p.id, p)
      return [...byId.values()]
    })
    return migrated
  }, [])

  const tasksDatabase = useMemo(
    () => databases.find((d) => d.isTasks) ?? databases[0] ?? null,
    [databases],
  )

  return {
    pages,
    databases,
    productivity,
    settings,
    setSettings,
    snapshots,
    updatePage,
    createPage,
    archivePage,
    restorePage,
    deletePagePermanent,
    duplicatePage,
    createDatabase,
    updateDatabase,
    deleteDatabase,
    addRow,
    updateCell,
    addProperty,
    updateProperty,
    deleteProperty,
    upsertView,
    deleteView,
    upsertHabit,
    deleteHabit,
    toggleHabit,
    addEvent,
    deleteEvent,
    addFocusSession,
    upsertGoal,
    deleteGoal,
    setWidgets,
    setWidgetOrder,
    setWidgetSize,
    upsertCustomWidget,
    deleteCustomWidget,
    moveCustomWidget,
    historyFor,
    snapshotNow,
    restoreSnapshot,
    importBackup,
    importLegacyNotes,
    tasksDatabase,
  }
}

export type WorkspaceApi = ReturnType<typeof useWorkspace>
