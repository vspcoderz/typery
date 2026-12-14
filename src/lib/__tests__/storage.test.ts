import { makeNote } from '@/test/factories'
import {
  NOTES_KEY,
  SETTINGS_KEY,
  appendSnapshot,
  loadNotes,
  loadSelectedId,
  loadSettings,
  mergeNotes,
  pruneSnapshots,
  sanitizeDrawing,
  sanitizeNote,
  saveNotes,
  saveSelectedId,
  saveSettings,
  snapshotsForNote,
  storageUsageBytes,
  validateBackup,
  MAX_SNAPSHOTS_PER_NOTE,
  MAX_SNAPSHOTS_TOTAL,
} from '@/lib/storage'
import type { NoteSnapshot } from '@/lib/types'

beforeEach(() => {
  localStorage.clear()
})

describe('notes persistence', () => {
  it('round-trips notes through localStorage', () => {
    const notes = [makeNote({ title: 'A' }), makeNote({ title: 'B' })]
    expect(saveNotes(notes)).toBe(true)
    expect(loadNotes()).toEqual(notes)
  })

  it('returns [] for corrupt JSON', () => {
    localStorage.setItem(NOTES_KEY, '{not json')
    expect(loadNotes()).toEqual([])
  })

  it('drops notes that are not objects', () => {
    localStorage.setItem(NOTES_KEY, JSON.stringify([42, null, { title: 'ok' }]))
    const loaded = loadNotes()
    expect(loaded).toHaveLength(1)
    expect(loaded[0].title).toBe('ok')
  })
})

describe('sanitizeNote', () => {
  it('fills defaults for partial notes', () => {
    const note = sanitizeNote({ title: 'Hi' })
    expect(note).toMatchObject({
      title: 'Hi',
      kind: 'markdown',
      content: '',
      tags: [],
      pinned: false,
    })
    expect(note?.id).toBeTruthy()
  })

  it('coerces stroke style / sloppiness enums', () => {
    const note = sanitizeNote({
      kind: 'drawing',
      drawing: {
        elements: [
          { type: 'rect', x: 0, y: 0, w: 1, h: 1, strokeStyle: 'wobbly', sloppiness: 'loose' },
          { type: 'rect', x: 0, y: 0, w: 1, h: 1, strokeStyle: 'dashed', sloppiness: 'artist' },
        ],
      },
    })
    const [a, b] = note?.drawing?.elements ?? []
    expect(a?.type === 'rect' && a.strokeStyle).toBe('solid')
    expect(a?.type === 'rect' && a.sloppiness).toBe('architect')
    expect(b?.type === 'rect' && b.strokeStyle).toBe('dashed')
    expect(b?.type === 'rect' && b.sloppiness).toBe('artist')
  })

  it('returns null for non-objects', () => {
    expect(sanitizeNote(42)).toBeNull()
    expect(sanitizeNote(null)).toBeNull()
    expect(sanitizeNote([1, 2])).toBeNull()
  })

  it('sanitizes drawings and drops invalid elements', () => {
    const note = sanitizeNote({
      id: 'd1',
      title: 'Board',
      kind: 'drawing',
      drawing: {
        elements: [
          { type: 'rect', x: 1, y: 2, w: 3, h: 4 },
          { type: 'bogus' },
          { type: 'line', points: [{ x: 0, y: 0 }] },
          { type: 'text', x: 5, y: 6, text: 'hey', fontSize: 9999 },
        ],
      },
    })
    expect(note?.kind).toBe('drawing')
    expect(note?.drawing?.elements).toHaveLength(2)
    const [rect, text] = note?.drawing?.elements ?? []
    expect(rect?.type).toBe('rect')
    expect(text?.type).toBe('text')
    if (text?.type === 'text') expect(text.fontSize).toBe(200)
  })

  it('defaults a drawing note to an empty board', () => {
    const note = sanitizeNote({ kind: 'drawing', title: 'Empty' })
    expect(note?.drawing).toEqual({ elements: [] })
  })
})

describe('sanitizeDrawing', () => {
  it('returns an empty board for garbage', () => {
    expect(sanitizeDrawing(undefined)).toEqual({ elements: [] })
    expect(sanitizeDrawing({ elements: 'nope' })).toEqual({ elements: [] })
  })
})

describe('settings + selection', () => {
  it('round-trips settings and coerces bad themes to system', () => {
    saveSettings({ theme: 'dark' })
    expect(loadSettings().theme).toBe('dark')
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ theme: 'neon' }))
    expect(loadSettings().theme).toBe('system')
  })

  it('round-trips the selected id', () => {
    saveSelectedId('abc')
    expect(loadSelectedId()).toBe('abc')
    saveSelectedId(null)
    expect(loadSelectedId()).toBeNull()
  })
})

describe('snapshots', () => {
  it('appendSnapshot stores kind/drawing copies', () => {
    const note = makeNote({
      kind: 'drawing',
      drawing: { elements: [{ id: 'e1', opacity: 1, type: 'rect', x: 0, y: 0, w: 1, h: 1, fill: 'none', stroke: '#000', strokeWidth: 1 }] },
    })
    const snaps = appendSnapshot([], note, 1000)
    expect(snaps).toHaveLength(1)
    expect(snaps[0].kind).toBe('drawing')
    expect(snaps[0].drawing?.elements[0].id).toBe('e1')
    // Mutating the source must not affect the snapshot.
    const sourceFirst = note.drawing?.elements[0]
    if (sourceFirst?.type === 'rect') sourceFirst.x = 999
    expect(snaps[0].drawing?.elements[0].type).toBe('rect')
    if (snaps[0].drawing?.elements[0].type === 'rect') {
      expect(snaps[0].drawing.elements[0].x).toBe(0)
    }
  })

  it('caps snapshots per note', () => {
    const note = makeNote()
    let snaps: NoteSnapshot[] = []
    for (let i = 0; i < MAX_SNAPSHOTS_PER_NOTE + 5; i++) {
      snaps = appendSnapshot(snaps, note, 1000 + i)
    }
    expect(snaps).toHaveLength(MAX_SNAPSHOTS_PER_NOTE)
    expect(snapshotsForNote(snaps, note.id)[0].savedAt).toBe(1000 + MAX_SNAPSHOTS_PER_NOTE + 4)
  })

  it('caps total snapshots', () => {
    const many: NoteSnapshot[] = Array.from({ length: 350 }, (_, i) => ({
      id: `s${i}`,
      noteId: `n${i % 20}`,
      title: 't',
      kind: 'markdown' as const,
      content: '',
      tags: [],
      savedAt: i,
    }))
    expect(pruneSnapshots(many)).toHaveLength(MAX_SNAPSHOTS_TOTAL)
  })
})

describe('validateBackup', () => {
  it('accepts a well-formed backup', () => {
    const backup = validateBackup({ app: 'typery', version: 1, notes: [{ title: 'x' }] })
    expect(backup.notes).toHaveLength(1)
    expect(backup.notes[0].kind).toBe('markdown')
  })

  it('rejects garbage', () => {
    expect(() => validateBackup(null)).toThrow()
    expect(() => validateBackup({ app: 'other', notes: [] })).toThrow(/not a Typery backup/)
    expect(() => validateBackup({ app: 'typery' })).toThrow(/missing its notes/)
  })
})

describe('mergeNotes', () => {
  it('adds new ids and updates existing ones', () => {
    const a1 = makeNote({ id: 'a', title: 'A v1' })
    const a2 = makeNote({ id: 'a', title: 'A v2' })
    const b = makeNote({ id: 'b', title: 'B' })
    const result = mergeNotes([a1], [a2, b])
    expect(result.added).toBe(1)
    expect(result.updated).toBe(1)
    expect(result.notes.find((n) => n.id === 'a')?.title).toBe('A v2')
    expect(result.notes).toHaveLength(2)
  })
})

describe('storageUsageBytes', () => {
  it('reports > 0 after saving', () => {
    expect(storageUsageBytes()).toBe(0)
    saveNotes([makeNote()])
    expect(storageUsageBytes()).toBeGreaterThan(0)
  })
})
