import { sanitizeDrawing } from './storage'
import type { DrawingData } from './types'
import type {
  BackupV2,
  CalendarEvent,
  CellValue,
  CustomWidget,
  CustomWidgetKind,
  Database,
  DbView,
  FocusSession,
  Goal,
  Habit,
  Page,
  PageSnapshot,
  Productivity,
  PropertyDef,
  WidgetSize,
  WorkspaceSettings,
} from './workspaceTypes'
import { BACKUP_V2_APP, BACKUP_V2_VERSION } from './workspaceTypes'
import { isPropertyType } from './database'
import { ALL_WIDGETS, DEFAULT_WIDGET_SIZES, isWidgetSize } from './workspaceTypes'
import { dateKey, parseDateKey } from './productivity'
import { uid } from './utils'

export const PAGES_KEY = 'typery.pages.v2'
export const DATABASES_KEY = 'typery.databases.v2'
export const PRODUCTIVITY_KEY = 'typery.productivity.v2'
export const WORKSPACE_SETTINGS_KEY = 'typery.workspace.v2'
export const PAGE_HISTORY_KEY = 'typery.pageHistory.v2'

export const MAX_PAGE_SNAPSHOTS_PER_PAGE = 25
export const MAX_PAGE_SNAPSHOTS_TOTAL = 300

function readJSON<T>(key: string, fallback: T): T {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(key)
  } catch {
    return fallback
  }
  if (raw == null) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    // Keep an untouched copy so a corrupt value is never silently
    // overwritten by the next auto-save.
    try {
      if (localStorage.getItem(`${key}.corrupt`) == null) {
        localStorage.setItem(`${key}.corrupt`, raw)
      }
    } catch {
      /* ignore */
    }
    console.warn(`Typery: could not parse ${key} — kept a copy at ${key}.corrupt`)
    return fallback
  }
}

function writeJSON(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function strOr(v: unknown, fallback: string): string {
  return typeof v === 'string' ? v : fallback
}

function numOr(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

function stringArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
}

function sanitizeCell(v: unknown): CellValue {
  if (v == null || typeof v === 'string' || typeof v === 'boolean') return v ?? null
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (Array.isArray(v))
    return v.filter((x): x is string => typeof x === 'string')
  return null
}

function sanitizeBlocks(v: unknown): unknown[] {
  if (!Array.isArray(v)) return []
  return v.filter((b) => isRecord(b) && typeof b.type === 'string')
}

export function sanitizePage(v: unknown): Page | null {
  if (!isRecord(v)) return null
  const now = Date.now()
  const drawing: DrawingData | undefined =
    v.drawing !== undefined ? sanitizeDrawing(v.drawing) : undefined
  const properties: Record<string, CellValue> = {}
  if (isRecord(v.properties)) {
    for (const [k, val] of Object.entries(v.properties)) properties[k] = sanitizeCell(val)
  }
  return {
    id: typeof v.id === 'string' && v.id ? v.id : uid(),
    title: strOr(v.title, 'Untitled'),
    icon: strOr(v.icon, '📄'),
    cover: typeof v.cover === 'string' && v.cover ? v.cover : null,
    parentId: typeof v.parentId === 'string' && v.parentId ? v.parentId : null,
    blocks: sanitizeBlocks(v.blocks),
    kind: v.kind === 'drawing' ? 'drawing' : 'page',
    drawing,
    tags: stringArray(v.tags),
    favorite: v.favorite === true,
    archived: v.archived === true,
    databaseId:
      typeof v.databaseId === 'string' && v.databaseId ? v.databaseId : null,
    properties,
    completedAt:
      typeof v.completedAt === 'number' && Number.isFinite(v.completedAt)
        ? v.completedAt
        : null,
    createdAt: numOr(v.createdAt, now),
    updatedAt: numOr(v.updatedAt, now),
  }
}

function sanitizeProperty(v: unknown): PropertyDef | null {
  if (!isRecord(v) || !isPropertyType(v.type)) return null
  return {
    id: typeof v.id === 'string' && v.id ? v.id : uid(),
    name: strOr(v.name, 'Property'),
    type: v.type,
    options: stringArray(v.options),
  }
}

function sanitizeView(v: unknown): DbView | null {
  if (!isRecord(v)) return null
  const types = ['table', 'board', 'calendar', 'gallery', 'list']
  const type = types.includes(String(v.type)) ? (v.type as DbView['type']) : 'table'
  const filters: DbView['filters'] = []
  if (Array.isArray(v.filters)) {
    for (const f of v.filters) {
      if (!isRecord(f) || typeof f.propertyId !== 'string') continue
      const ops = ['equals', 'not-equals', 'contains', 'is-empty', 'is-not-empty']
      if (!ops.includes(String(f.operator))) continue
      filters.push({
        propertyId: f.propertyId,
        operator: f.operator as DbView['filters'][number]['operator'],
        value: sanitizeCell(f.value),
      })
    }
  }
  return {
    id: typeof v.id === 'string' && v.id ? v.id : uid(),
    name: strOr(v.name, 'View'),
    type,
    groupByPropertyId:
      typeof v.groupByPropertyId === 'string' ? v.groupByPropertyId : null,
    datePropertyId:
      typeof v.datePropertyId === 'string' ? v.datePropertyId : null,
    filters,
    sortPropertyId: typeof v.sortPropertyId === 'string' ? v.sortPropertyId : null,
    sortDirection: v.sortDirection === 'desc' ? 'desc' : 'asc',
  }
}

export function sanitizeDatabase(v: unknown): Database | null {
  if (!isRecord(v)) return null
  const now = Date.now()
  return {
    id: typeof v.id === 'string' && v.id ? v.id : uid(),
    title: strOr(v.title, 'Untitled database'),
    icon: strOr(v.icon, '🗃️'),
    parentId: typeof v.parentId === 'string' && v.parentId ? v.parentId : null,
    isTasks: v.isTasks === true,
    schema: Array.isArray(v.schema)
      ? v.schema.map(sanitizeProperty).filter((p): p is PropertyDef => p !== null)
      : [],
    views: Array.isArray(v.views)
      ? v.views.map(sanitizeView).filter((x): x is DbView => x !== null)
      : [],
    createdAt: numOr(v.createdAt, now),
    updatedAt: numOr(v.updatedAt, now),
  }
}

function sanitizeHabit(v: unknown): Habit | null {
  if (!isRecord(v)) return null
  const logs: Record<string, boolean> = {}
  if (isRecord(v.logs)) {
    for (const [k, val] of Object.entries(v.logs)) logs[k] = val === true
  }
  return {
    id: typeof v.id === 'string' && v.id ? v.id : uid(),
    name: strOr(v.name, 'Habit'),
    icon: strOr(v.icon, '✅'),
    targetPerWeek: Math.min(7, Math.max(1, Math.round(numOr(v.targetPerWeek, 7)))),
    logs,
    createdAt: numOr(v.createdAt, Date.now()),
  }
}

function sanitizeSession(v: unknown): FocusSession | null {
  if (!isRecord(v)) return null
  return {
    id: typeof v.id === 'string' && v.id ? v.id : uid(),
    taskPageId: typeof v.taskPageId === 'string' ? v.taskPageId : null,
    minutes: Math.max(0, numOr(v.minutes, 0)),
    mode: v.mode === 'break' ? 'break' : 'focus',
    startedAt: numOr(v.startedAt, Date.now()),
    endedAt: numOr(v.endedAt, Date.now()),
  }
}

function sanitizeGoal(v: unknown): Goal | null {
  if (!isRecord(v)) return null
  return {
    id: typeof v.id === 'string' && v.id ? v.id : uid(),
    title: strOr(v.title, 'Goal'),
    icon: strOr(v.icon, '🎯'),
    target: Math.max(0, numOr(v.target, 100)),
    current: Math.max(0, numOr(v.current, 0)),
    unit: strOr(v.unit, ''),
    deadline: typeof v.deadline === 'string' ? v.deadline : null,
    createdAt: numOr(v.createdAt, Date.now()),
  }
}

function sanitizeCustomWidget(v: unknown): CustomWidget | null {
  if (!isRecord(v)) return null
  const kinds = ['image', 'html', 'js', 'url']
  if (!kinds.includes(String(v.kind))) return null
  const content = strOr(v.content, '').slice(0, 3_000_000)
  if (!content) return null
  return {
    id: typeof v.id === 'string' && v.id ? v.id : uid(),
    title: strOr(v.title, 'Widget').slice(0, 120),
    kind: v.kind as CustomWidgetKind,
    content,
    height: Math.min(900, Math.max(120, Math.round(numOr(v.height, 260)))),
  }
}

export function sanitizeEvent(v: unknown): CalendarEvent | null {
  if (!isRecord(v)) return null
  const date = strOr(v.date, '')
  // Real calendar dates only: `2026-13-45` must not round-trip.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || dateKey(parseDateKey(date)) !== date) {
    return null
  }
  // `HH:MM` with real hour/minute ranges.
  const time =
    typeof v.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.time) ? v.time : null
  return {
    id: typeof v.id === 'string' && v.id ? v.id : uid(),
    title: strOr(v.title, 'Event').slice(0, 200),
    date,
    time,
    createdAt: numOr(v.createdAt, Date.now()),
  }
}

export function sanitizeProductivity(v: unknown): Productivity {
  const empty: Productivity = { habits: [], focusSessions: [], goals: [], widgets: [...ALL_WIDGETS], customWidgets: [], widgetOrder: [...ALL_WIDGETS], widgetSizes: { ...DEFAULT_WIDGET_SIZES }, events: [] }
  if (!isRecord(v)) return empty
  // An empty `widgets` array is a real state (every widget hidden); only a
  // missing or unreadable field falls back to showing every widget.
  const storedWidgets = Array.isArray(v.widgets)
    ? v.widgets.filter((w): w is string => typeof w === 'string')
    : null
  const validWidgets =
    storedWidgets?.filter((w) => (ALL_WIDGETS as readonly string[]).includes(w)) ?? []
  const customWidgets = Array.isArray(v.customWidgets)
    ? v.customWidgets.map(sanitizeCustomWidget).filter((w): w is CustomWidget => w !== null)
    : []
  const widgetSizes: Record<string, WidgetSize> = { ...DEFAULT_WIDGET_SIZES }
  if (isRecord(v.widgetSizes)) {
    for (const [k, val] of Object.entries(v.widgetSizes)) {
      if (isWidgetSize(val)) widgetSizes[k] = val
    }
  }
  const knownIds = new Set<string>([...ALL_WIDGETS, ...customWidgets.map((w) => w.id)])
  const seen = new Set<string>()
  const widgetOrder = stringArray(v.widgetOrder).filter((id) => {
    if (!knownIds.has(id) || seen.has(id)) return false
    seen.add(id)
    return true
  })
  for (const id of [...ALL_WIDGETS, ...customWidgets.map((w) => w.id)]) {
    if (!seen.has(id)) { widgetOrder.push(id); seen.add(id) }
  }
  return {
    events: Array.isArray(v.events)
      ? v.events.map(sanitizeEvent).filter((e): e is CalendarEvent => e !== null)
      : [],
    habits: Array.isArray(v.habits)
      ? v.habits.map(sanitizeHabit).filter((h): h is Habit => h !== null)
      : [],
    focusSessions: Array.isArray(v.focusSessions)
      ? v.focusSessions.map(sanitizeSession).filter((s): s is FocusSession => s !== null)
      : [],
    goals: Array.isArray(v.goals)
      ? v.goals.map(sanitizeGoal).filter((g): g is Goal => g !== null)
      : [],
    widgets:
      storedWidgets && (storedWidgets.length === 0 || validWidgets.length > 0)
        ? validWidgets
        : [...ALL_WIDGETS],
    customWidgets,
    widgetOrder,
    widgetSizes,
  }
}

export function sanitizeWorkspaceSettings(v: unknown): WorkspaceSettings {
  const fallback: WorkspaceSettings = { workspaceName: 'Typery', pomodoroMinutes: 25, breakMinutes: 5 }
  if (!isRecord(v)) return fallback
  return {
    workspaceName: (typeof v.workspaceName === 'string' && v.workspaceName.trim() ? v.workspaceName.trim() : 'Typery').slice(0, 40),
    pomodoroMinutes: Math.min(180, Math.max(1, numOr(v.pomodoroMinutes, 25))),
    breakMinutes: Math.min(60, Math.max(1, numOr(v.breakMinutes, 5))),
  }
}

export function loadPages(): Page[] | null {
  const raw = readJSON<unknown>(PAGES_KEY, null)
  if (!Array.isArray(raw)) return null
  return raw.map(sanitizePage).filter((p): p is Page => p !== null)
}

export function savePages(pages: Page[]): boolean {
  return writeJSON(PAGES_KEY, pages)
}

export function loadDatabases(): Database[] {
  const raw = readJSON<unknown>(DATABASES_KEY, [])
  if (!Array.isArray(raw)) return []
  return raw.map(sanitizeDatabase).filter((d): d is Database => d !== null)
}

export function saveDatabases(dbs: Database[]): boolean {
  return writeJSON(DATABASES_KEY, dbs)
}

export function loadProductivity(): Productivity {
  return sanitizeProductivity(readJSON<unknown>(PRODUCTIVITY_KEY, null))
}

export function saveProductivity(p: Productivity): boolean {
  return writeJSON(PRODUCTIVITY_KEY, p)
}

export function loadWorkspaceSettings(): WorkspaceSettings {
  return sanitizeWorkspaceSettings(readJSON<unknown>(WORKSPACE_SETTINGS_KEY, null))
}

export function saveWorkspaceSettings(s: WorkspaceSettings): boolean {
  return writeJSON(WORKSPACE_SETTINGS_KEY, s)
}

// ---------------------------------------------------------------------------
// Page history snapshots
// ---------------------------------------------------------------------------

function sanitizeSnapshot(v: unknown): PageSnapshot | null {
  if (!isRecord(v) || typeof v.pageId !== 'string' || !v.pageId) return null
  return {
    id: typeof v.id === 'string' && v.id ? v.id : uid(),
    pageId: v.pageId,
    title: strOr(v.title, 'Untitled'),
    blocks: sanitizeBlocks(v.blocks),
    savedAt: numOr(v.savedAt, Date.now()),
  }
}

export function loadPageSnapshots(): PageSnapshot[] {
  const raw = readJSON<unknown>(PAGE_HISTORY_KEY, [])
  if (!Array.isArray(raw)) return []
  return raw.map(sanitizeSnapshot).filter((s): s is PageSnapshot => s !== null)
}

/** Enforce per-page and global caps, newest first. Pure. */
export function prunePageSnapshots(snaps: PageSnapshot[]): PageSnapshot[] {
  const sorted = [...snaps].sort((a, b) => b.savedAt - a.savedAt)
  const perPage = new Map<string, number>()
  const kept: PageSnapshot[] = []
  for (const s of sorted) {
    const count = perPage.get(s.pageId) ?? 0
    if (count >= MAX_PAGE_SNAPSHOTS_PER_PAGE) continue
    perPage.set(s.pageId, count + 1)
    kept.push(s)
  }
  return kept.slice(0, MAX_PAGE_SNAPSHOTS_TOTAL)
}

export function appendPageSnapshot(
  snaps: PageSnapshot[],
  page: Pick<Page, 'id' | 'title' | 'blocks'>,
  savedAt = Date.now(),
): PageSnapshot[] {
  const snap: PageSnapshot = {
    id: uid(),
    pageId: page.id,
    title: page.title,
    blocks: structuredClone(page.blocks),
    savedAt,
  }
  return prunePageSnapshots([snap, ...snaps])
}

export function snapshotsForPage(snaps: PageSnapshot[], pageId: string): PageSnapshot[] {
  return snaps.filter((s) => s.pageId === pageId).sort((a, b) => b.savedAt - a.savedAt)
}

export function savePageSnapshots(snaps: PageSnapshot[]): boolean {
  return writeJSON(PAGE_HISTORY_KEY, prunePageSnapshots(snaps))
}

// ---------------------------------------------------------------------------
// Backup v2
// ---------------------------------------------------------------------------

export function validateBackupV2(data: unknown): BackupV2 {
  if (!isRecord(data)) throw new Error('Not a Typery backup file.')
  if (data.app !== BACKUP_V2_APP) throw new Error('This JSON file is not a Typery backup.')
  if (!Array.isArray(data.pages) || !Array.isArray(data.databases))
    throw new Error('Backup is missing its pages or databases.')
  return {
    app: BACKUP_V2_APP,
    version: BACKUP_V2_VERSION,
    exportedAt: strOr(data.exportedAt, new Date().toISOString()),
    pages: data.pages.map(sanitizePage).filter((p): p is Page => p !== null),
    databases: data.databases
      .map(sanitizeDatabase)
      .filter((d): d is Database => d !== null),
    productivity: sanitizeProductivity(data.productivity),
    settings: sanitizeWorkspaceSettings(data.settings),
  }
}

export function buildBackupV2(
  pages: Page[],
  databases: Database[],
  productivity: Productivity,
  settings: WorkspaceSettings,
): BackupV2 {
  return {
    app: BACKUP_V2_APP,
    version: BACKUP_V2_VERSION,
    exportedAt: new Date().toISOString(),
    pages,
    databases,
    productivity,
    settings,
  }
}

export interface MergeV2Result {
  pages: Page[]
  databases: Database[]
  addedPages: number
  updatedPages: number
}

/** Merge by id — incoming wins. Pure. */
export function mergeBackupV2(
  existingPages: Page[],
  existingDbs: Database[],
  incoming: BackupV2,
): MergeV2Result {
  const pageMap = new Map(existingPages.map((p) => [p.id, p]))
  let addedPages = 0
  let updatedPages = 0
  for (const p of incoming.pages) {
    if (pageMap.has(p.id)) updatedPages += 1
    else addedPages += 1
    pageMap.set(p.id, p)
  }
  const dbMap = new Map(existingDbs.map((d) => [d.id, d]))
  for (const d of incoming.databases) dbMap.set(d.id, d)
  return {
    pages: [...pageMap.values()],
    databases: [...dbMap.values()],
    addedPages,
    updatedPages,
  }
}
