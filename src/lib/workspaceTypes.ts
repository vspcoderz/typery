import type { DrawingData } from './types'

/** A Notion-style page. DB rows are pages with `databaseId` set. */
export interface Page {
  id: string
  title: string
  icon: string
  cover: string | null
  parentId: string | null
  /** BlockNote document JSON (opaque, schema-versioned by BlockNote). */
  blocks: unknown[]
  kind: 'page' | 'drawing'
  drawing?: DrawingData
  tags: string[]
  favorite: boolean
  archived: boolean
  databaseId: string | null
  properties: Record<string, CellValue>
  /** Set when a status cell flips to Done (analytics). */
  completedAt: number | null
  createdAt: number
  updatedAt: number
}

export type CellValue = string | number | boolean | string[] | null

export type PropertyType =
  | 'text'
  | 'number'
  | 'select'
  | 'multi-select'
  | 'status'
  | 'date'
  | 'checkbox'
  | 'url'

export interface PropertyDef {
  id: string
  name: string
  type: PropertyType
  options: string[]
}

export type ViewType = 'table' | 'board' | 'calendar' | 'gallery' | 'list'

export interface ViewFilter {
  propertyId: string
  operator: 'equals' | 'not-equals' | 'contains' | 'is-empty' | 'is-not-empty'
  value: CellValue
}

export interface DbView {
  id: string
  name: string
  type: ViewType
  groupByPropertyId: string | null
  datePropertyId: string | null
  filters: ViewFilter[]
  sortPropertyId: string | null
  sortDirection: 'asc' | 'desc'
}

export interface Database {
  id: string
  title: string
  icon: string
  parentId: string | null
  /** Marks the seeded productivity tasks database. */
  isTasks: boolean
  schema: PropertyDef[]
  views: DbView[]
  createdAt: number
  updatedAt: number
}

export interface Habit {
  id: string
  name: string
  icon: string
  targetPerWeek: number
  logs: Record<string, boolean>
  createdAt: number
}

export interface FocusSession {
  id: string
  taskPageId: string | null
  minutes: number
  mode: 'focus' | 'break'
  startedAt: number
  endedAt: number
}

export interface Goal {
  id: string
  title: string
  icon: string
  target: number
  current: number
  unit: string
  deadline: string | null
  createdAt: number
}

export type CustomWidgetKind = 'image' | 'html' | 'js' | 'url'

export interface CustomWidget {
  id: string
  title: string
  kind: CustomWidgetKind
  /** Image URL/data-URL, HTML markup, JS code, or web-page URL, by kind. */
  content: string
  /** Render height in px (clamped 120..900). */
  height: number
}

export interface CalendarEvent {
  id: string
  title: string
  /** YYYY-MM-DD */
  date: string
  /** HH:MM or null for all-day */
  time: string | null
  createdAt: number
}

export interface Productivity {
  habits: Habit[]
  events: CalendarEvent[]
  focusSessions: FocusSession[]
  goals: Goal[]
  /** Visible dashboard widget ids, in display order. */
  widgets: string[]
  /** User-created dashboard widgets (image / HTML / JS / web embeds). */
  customWidgets: CustomWidget[]
  /** Unified dashboard order: built-in ids + custom widget ids. */
  widgetOrder: string[]
  /** Footprint per widget id (built-in or custom), cols:rows. */
  widgetSizes: Record<string, WidgetSize>
}

export interface WorkspaceSettings {
  workspaceName: string
  pomodoroMinutes: number
  breakMinutes: number
}

export interface PageSnapshot {
  id: string
  pageId: string
  title: string
  blocks: unknown[]
  savedAt: number
}

export interface BackupV2 {
  app: 'typery'
  version: 2
  exportedAt: string
  pages: Page[]
  databases: Database[]
  productivity: Productivity
  settings: WorkspaceSettings
}

export const BACKUP_V2_APP = 'typery' as const
export const BACKUP_V2_VERSION = 2 as const

export const ALL_WIDGETS = [
  'today',
  'calendar',
  'habits',
  'pomodoro',
  'goals',
  'analytics',
  'recent',
] as const
export type WidgetId = (typeof ALL_WIDGETS)[number]

export type WidgetSize = '1:1' | '2:1' | '1:2' | '2:2'

export const WIDGET_SIZES: WidgetSize[] = ['1:1', '2:1', '1:2', '2:2']

export function isWidgetSize(v: unknown): v is WidgetSize {
  return typeof v === 'string' && (WIDGET_SIZES as string[]).includes(v)
}

/** Default footprint (cols:rows) per built-in widget in the 4-column grid. */
export const DEFAULT_WIDGET_SIZES: Record<WidgetId, WidgetSize> = {
  today: '2:1',
  calendar: '2:2',
  habits: '1:2',
  pomodoro: '2:1',
  goals: '2:1',
  analytics: '2:1',
  recent: '1:1',
}

export function widgetSizeClass(size: WidgetSize): string {
  switch (size) {
    case '2:1':
      return 'sm:col-span-2 sm:row-span-1'
    case '1:2':
      return 'sm:col-span-1 sm:row-span-2'
    case '2:2':
      return 'sm:col-span-2 sm:row-span-2'
    default:
      return 'sm:col-span-1 sm:row-span-1'
  }
}

export const STATUS_OPTIONS = ['Not started', 'In progress', 'Done']
export const PRIORITY_OPTIONS = ['Low', 'Medium', 'High', 'Urgent']
