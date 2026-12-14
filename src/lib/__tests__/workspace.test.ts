import { describe, expect, it } from 'vitest'
import { groupRows, queryRows } from '../database'
import type { DbView, Page } from '../workspaceTypes'
import { migrateLegacyNotes } from '../migration'
import {
  habitCompletion,
  habitStreak,
  focusMinutesPerDay,
  goalProgress,
} from '../productivity'
import { blocksToMarkdown, blocksToText } from '../blocksText'
import {
  appendPageSnapshot,
  prunePageSnapshots,
  sanitizeDatabase,
  sanitizePage,
  sanitizeProductivity,
  validateBackupV2,
} from '../workspaceStorage'
import type { Database, Habit } from '../workspaceTypes'
import type { Note } from '../types'

function page(partial: Partial<Page>): Page {
  return {
    id: 'p1',
    title: 'T',
    icon: '📄',
    cover: null,
    parentId: null,
    blocks: [],
    kind: 'page',
    tags: [],
    favorite: false,
    archived: false,
    databaseId: 'db1',
    properties: {},
    completedAt: null,
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

const db: Database = {
  id: 'db1',
  title: 'Tasks',
  icon: '✅',
  parentId: null,
  isTasks: true,
  schema: [
    { id: 'status', name: 'Status', type: 'status', options: ['Todo', 'Done'] },
    { id: 'due', name: 'Due', type: 'date', options: [] },
  ],
  views: [],
  createdAt: 1,
  updatedAt: 1,
}

function view(partial: Partial<DbView>): DbView {
  return {
    id: 'v1',
    name: 'V',
    type: 'table',
    groupByPropertyId: null,
    datePropertyId: null,
    filters: [],
    sortPropertyId: null,
    sortDirection: 'asc',
    ...partial,
  }
}

describe('database engine', () => {
  it('filters rows by view filters', () => {
    const pages = [
      page({ id: 'a', properties: { status: 'Todo' } }),
      page({ id: 'b', properties: { status: 'Done' } }),
      page({ id: 'c', properties: { status: 'Todo' }, archived: true }),
      page({ id: 'd', databaseId: 'other', properties: { status: 'Todo' } }),
    ]
    const rows = queryRows(
      pages,
      db,
      view({ filters: [{ propertyId: 'status', operator: 'equals', value: 'Todo' }] }),
    )
    expect(rows.map((r) => r.id)).toEqual(['a'])
  })

  it('sorts by a date property descending', () => {
    const pages = [
      page({ id: 'a', properties: { due: '2026-01-01' } }),
      page({ id: 'b', properties: { due: '2026-03-01' } }),
    ]
    const rows = queryRows(pages, db, view({ sortPropertyId: 'due', sortDirection: 'desc' }))
    expect(rows.map((r) => r.id)).toEqual(['b', 'a'])
  })

  it('groups rows in option order', () => {
    const pages = [
      page({ id: 'a', properties: { status: 'Done' } }),
      page({ id: 'b', properties: { status: 'Todo' } }),
    ]
    const groups = groupRows(pages, db, 'status')
    expect(groups.map((g) => g.key)).toEqual(['Todo', 'Done'])
    expect(groups[0]?.rows.map((r) => r.id)).toEqual(['b'])
    expect(groups[1]?.rows.map((r) => r.id)).toEqual(['a'])
  })
})

describe('productivity math', () => {
  const habit: Habit = {
    id: 'h1',
    name: 'Run',
    icon: '🏃',
    targetPerWeek: 7,
    logs: { '2026-01-03': true, '2026-01-02': true, '2026-01-01': true },
    createdAt: 0,
  }
  it('computes streak ending today', () => {
    expect(habitStreak(habit, '2026-01-03')).toBe(3)
    expect(habitStreak(habit, '2026-01-04')).toBe(3)
    expect(habitStreak(habit, '2026-01-10')).toBe(0)
  })
  it('computes completion and goal progress', () => {
    expect(habitCompletion(habit, 7, '2026-01-03')).toBeCloseTo(3 / 7)
    expect(goalProgress({ id: 'g', title: 'G', icon: '🎯', target: 4, current: 10, unit: '', deadline: null, createdAt: 0 })).toBe(1)
  })
  it('buckets focus minutes per day', () => {
    const days = focusMinutesPerDay(
      [
        { id: 's', taskPageId: null, minutes: 25, mode: 'focus', startedAt: 0, endedAt: new Date(2026, 0, 3, 10).getTime() },
        { id: 's2', taskPageId: null, minutes: 5, mode: 'break', startedAt: 0, endedAt: new Date(2026, 0, 3, 11).getTime() },
      ],
      3,
      '2026-01-03',
    )
    expect(days.map((d) => d.minutes)).toEqual([0, 0, 25])
  })
})

describe('migration', () => {
  const note: Note = {
    id: 'n1',
    title: 'Old',
    kind: 'markdown',
    content: '# Hi\n\nbody',
    tags: ['a'],
    pinned: true,
    createdAt: 1,
    updatedAt: 2,
  }
  it('maps pinned->favorite and converts content', () => {
    const pages = migrateLegacyNotes([note], () => [{ type: 'paragraph' }])
    expect(pages[0]?.favorite).toBe(true)
    expect(pages[0]?.blocks).toEqual([{ type: 'paragraph' }])
  })
  it('falls back to plain text when converter throws', () => {
    const pages = migrateLegacyNotes([note], () => {
      throw new Error('boom')
    })
    expect(pages[0]?.blocks).toHaveLength(2)
  })
  it('keeps drawings as drawing pages', () => {
    const drawing: Note = { ...note, kind: 'drawing', content: '', drawing: { elements: [] } }
    const pages = migrateLegacyNotes([drawing], () => [])
    expect(pages[0]?.kind).toBe('drawing')
  })
})

describe('workspace storage sanitizers', () => {
  it('sanitizes hostile pages and databases', () => {
    expect(sanitizePage({ title: 42, blocks: 'nope', properties: { x: { bad: 1 } } })?.title).toBe('Untitled')
    expect(sanitizePage({ title: 42 })?.blocks).toEqual([])
    expect(sanitizeDatabase({ title: 'D', schema: [{ type: 'wat' }] })?.schema).toEqual([])
  })
  it('sanitizes productivity widgets', () => {
    const p = sanitizeProductivity({ widgets: ['today', 'bogus'] })
    expect(p.widgets).toEqual(['today'])
  })
  it('validates v2 backups and rejects v1', () => {
    expect(() =>
      validateBackupV2({ app: 'typery', version: 1, pages: [], databases: [] }),
    ).not.toThrow()
    expect(() => validateBackupV2({ app: 'nope', pages: [], databases: [] })).toThrow()
  })
  it('prunes page snapshots per page', () => {
    let snaps: ReturnType<typeof appendPageSnapshot> = []
    for (let i = 0; i < 30; i++) {
      snaps = appendPageSnapshot(snaps, { id: 'p', title: 'T', blocks: [] }, i)
    }
    expect(snaps).toHaveLength(25)
    expect(sanitizePage(null)).toBeNull()
    expect(prunePageSnapshots([])).toEqual([])
  })
})

describe('widget model sanitization', () => {
  it('keeps valid custom widgets, clamps heights, orders ids once', () => {
    const p = sanitizeProductivity({
      widgets: ['today'],
      customWidgets: [
        { id: 'w1', kind: 'html', title: 'T', content: '<p>x</p>', height: 9999 },
        { id: 'w2', kind: 'bogus', title: 'Bad', content: 'x' },
        { id: 'w3', kind: 'image', title: 'Pic', content: 'https://x/y.png' },
      ],
      widgetOrder: ['w1', 'today', 'today', 'nope'],
      widgetSizes: { today: '2:2', w1: 'bogus', habits: '1:2' },
    })
    expect(p.customWidgets.map((w) => w.id)).toEqual(['w1', 'w3'])
    expect(p.customWidgets[0]?.height).toBe(900)
    expect(p.widgetOrder).toEqual(['w1', 'today', 'calendar', 'habits', 'pomodoro', 'goals', 'analytics', 'recent', 'w3'])
    expect(p.widgetSizes.today).toBe('2:2')
    expect(p.widgetSizes.habits).toBe('1:2')
    expect(p.widgetSizes.recent).toBe('1:1')
  })
})

describe('blocks text export', () => {
  it('renders headings, checks and mermaid to markdown', () => {
    const md = blocksToMarkdown([
      { type: 'heading', props: { level: 2 }, content: [{ type: 'text', text: 'Hi' }] },
      { type: 'checkListItem', props: { checked: true }, content: [{ type: 'text', text: 'Done' }] },
      { type: 'mermaid', props: { code: 'A-->B' } },
    ])
    expect(md).toContain('## Hi')
    expect(md).toContain('- [x] Done')
    expect(md).toContain('```mermaid')
    expect(blocksToText([{ type: 'paragraph', content: [{ type: 'text', text: 'a #b' }] }])).toBe('a b')
  })
})
