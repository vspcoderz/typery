import type {
  CellValue,
  Database,
  DbView,
  Page,
  PropertyDef,
  PropertyType,
} from './workspaceTypes'
import { uid } from './utils'

export const TITLE_PROPERTY_ID = 'title'

/**
 * Synthetic cell key used by calendar views for rows that carry their own
 * date instead of one stored in a database property (calendar events).
 */
export const EVENT_DATE_PROPERTY = '__event_date__'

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

export function isPropertyType(v: unknown): v is PropertyType {
  return typeof v === 'string' && (PROPERTY_TYPES as string[]).includes(v)
}

export function defaultCellFor(prop: PropertyDef): CellValue {
  switch (prop.type) {
    case 'number':
      return null
    case 'checkbox':
      return false
    case 'multi-select':
      return []
    case 'status':
      return prop.options[0] ?? null
    default:
      return null
  }
}

export function cellToString(value: CellValue | undefined): string {
  if (value == null) return ''
  if (Array.isArray(value)) return value.join(', ')
  if (typeof value === 'boolean') return value ? 'Yes' : ''
  return String(value)
}

function compareValues(a: CellValue, b: CellValue): number {
  if (a == null && b == null) return 0
  if (a == null) return 1
  if (b == null) return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (typeof a === 'boolean' && typeof b === 'boolean')
    return a === b ? 0 : a ? 1 : -1
  return cellToString(a).localeCompare(cellToString(b))
}

function matchesFilter(page: Page, filter: DbView['filters'][number]): boolean {
  const value =
    filter.propertyId === TITLE_PROPERTY_ID
      ? page.title
      : page.properties[filter.propertyId]
  switch (filter.operator) {
    case 'is-empty':
      return value == null || value === '' || (Array.isArray(value) && value.length === 0)
    case 'is-not-empty':
      return !(value == null || value === '' || (Array.isArray(value) && value.length === 0))
    case 'equals':
      return cellToString(value) === cellToString(filter.value)
    case 'not-equals':
      return cellToString(value) !== cellToString(filter.value)
    case 'contains':
      return cellToString(value).toLowerCase().includes(cellToString(filter.value).toLowerCase())
  }
}

/** Rows of a database after view filters + sort. Pure. */
export function queryRows(
  pages: Page[],
  database: Database,
  view: DbView,
): Page[] {
  const rows = pages.filter((p) => p.databaseId === database.id && !p.archived)
  const filtered = rows.filter((r) => view.filters.every((f) => matchesFilter(r, f)))
  if (!view.sortPropertyId) return filtered
  const propId = view.sortPropertyId
  const dir = view.sortDirection === 'desc' ? -1 : 1
  return [...filtered].sort((a, b) => {
    const av =
      propId === TITLE_PROPERTY_ID ? a.title : a.properties[propId]
    const bv =
      propId === TITLE_PROPERTY_ID ? b.title : b.properties[propId]
    const cmp = compareValues(av ?? null, bv ?? null)
    return cmp === 0 ? a.createdAt - b.createdAt : cmp * dir
  })
}

export interface RowGroup {
  key: string
  label: string
  rows: Page[]
}

/** Group rows by a select/status property (option order preserved). */
export function groupRows(
  rows: Page[],
  database: Database,
  groupByPropertyId: string | null,
): RowGroup[] {
  if (!groupByPropertyId) return [{ key: '__all__', label: 'All', rows }]
  const prop = database.schema.find((p) => p.id === groupByPropertyId)
  if (!prop) return [{ key: '__all__', label: 'All', rows }]
  const groups: RowGroup[] = prop.options.map((opt) => ({
    key: opt,
    label: opt,
    rows: [],
  }))
  const extra = new Map<string, RowGroup>()
  for (const row of rows) {
    const raw = row.properties[groupByPropertyId]
    const labels = Array.isArray(raw) ? raw : [cellToString(raw)]
    for (const label of labels) {
      const g =
        groups.find((x) => x.key === label) ??
        extra.get(label) ??
        (() => {
          const ng: RowGroup = { key: label || '__empty__', label: label || '—', rows: [] }
          extra.set(ng.key, ng)
          return ng
        })()
      g.rows.push(row)
    }
    // The loop above already files `['']` under the __empty__ key; only a
    // truly empty label list (empty multi-select) needs the extra push.
    if (labels.length === 0) {
      const g =
        extra.get('__empty__') ??
        (() => {
          const ng: RowGroup = { key: '__empty__', label: '—', rows: [] }
          extra.set(ng.key, ng)
          return ng
        })()
      g.rows.push(row)
    }
  }
  return [...groups, ...extra.values()]
}

export function makeProperty(
  name: string,
  type: PropertyType,
  options: string[] = [],
): PropertyDef {
  return { id: uid(), name: name || 'Property', type, options }
}

export function makeView(name: string, type: DbView['type']): DbView {
  return {
    id: uid(),
    name,
    type,
    groupByPropertyId: null,
    datePropertyId: null,
    filters: [],
    sortPropertyId: null,
    sortDirection: 'asc',
  }
}

/** First date-typed property, for calendar defaulting. */
export function firstDateProperty(database: Database): PropertyDef | null {
  return database.schema.find((p) => p.type === 'date') ?? null
}

/** First status/select property usable for board grouping. */
export function firstGroupableProperty(database: Database): PropertyDef | null {
  return (
    database.schema.find((p) => p.type === 'status' || p.type === 'select') ??
    null
  )
}

export function emptyBlocks(): unknown[] {
  return [{ type: 'paragraph', content: [] }]
}
