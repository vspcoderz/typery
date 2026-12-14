import { act, renderHook } from '@testing-library/react'
import { collectTags, filterNotes, sortNotes, useNotes } from '@/hooks/useNotes'
import { loadNotes, loadSnapshots } from '@/lib/storage'
import { makeNote } from '@/test/factories'

type NotesApi = ReturnType<typeof useNotes>

/** createNote reads/writes refs — must run inside act() to flush renders. */
function createNoteInAct(
  result: { current: NotesApi },
  init?: Parameters<NotesApi['createNote']>[0],
) {
  let created!: ReturnType<NotesApi['createNote']>
  act(() => {
    created = result.current.createNote(init)
  })
  return created
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useNotes seeding', () => {
  it('seeds welcome, playground and drawing demo on first run', () => {
    const { result } = renderHook(() => useNotes())
    expect(result.current.notes).toHaveLength(3)
    expect(result.current.notes[0].title).toBe('Welcome to Typery')
    expect(result.current.notes[0].pinned).toBe(true)
    expect(result.current.notes.some((n) => n.kind === 'drawing')).toBe(true)
    expect(result.current.selectedNote?.id).toBe(result.current.notes[0].id)
  })
})

describe('useNotes CRUD', () => {
  it('creates markdown and drawing notes', () => {
    const { result } = renderHook(() => useNotes())
    let created = createNoteInAct(result)
    expect(created.kind).toBe('markdown')
    expect(result.current.selectedNote?.id).toBe(created.id)

    created = createNoteInAct(result, {
      kind: 'drawing',
      title: 'Board',
      drawing: { elements: [] },
    })
    expect(created.kind).toBe('drawing')
    expect(result.current.selectedNote?.kind).toBe('drawing')
  })

  it('persists edits after the debounce window', () => {
    const { result } = renderHook(() => useNotes())
    const note = createNoteInAct(result)
    act(() => {
      result.current.updateNote(note.id, { content: '# persisted' })
    })
    expect(loadNotes().find((n) => n.id === note.id)?.content).not.toBe('# persisted')
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(loadNotes().find((n) => n.id === note.id)?.content).toBe('# persisted')
  })

  it('snapshots throttled edits and restores them', () => {
    const { result } = renderHook(() => useNotes())
    const note = createNoteInAct(result, { content: 'v1' })
    act(() => {
      result.current.updateNote(note.id, { content: 'v2' })
    })
    expect(result.current.historyFor(note.id)).toHaveLength(1)

    // Within the throttle window no new snapshot.
    act(() => {
      result.current.updateNote(note.id, { content: 'v3' })
    })
    expect(result.current.historyFor(note.id)).toHaveLength(1)

    // After 30s a new snapshot is taken.
    act(() => {
      vi.advanceTimersByTime(31_000)
    })
    act(() => {
      result.current.updateNote(note.id, { content: 'v4' })
    })
    expect(result.current.historyFor(note.id)).toHaveLength(2)

    const first = result.current.historyFor(note.id)[1]
    act(() => {
      result.current.restoreSnapshot(first)
    })
    expect(
      result.current.notes.find((n) => n.id === note.id)?.content,
    ).toBe('v2')
  })

  it('deletes note and its snapshots', () => {
    const { result } = renderHook(() => useNotes())
    const note = createNoteInAct(result, { content: 'doomed' })
    act(() => {
      result.current.updateNote(note.id, { content: 'doomed v2' })
    })
    expect(loadSnapshots().some((s) => s.noteId === note.id)).toBe(true)

    act(() => {
      result.current.deleteNote(note.id)
    })
    expect(result.current.notes.some((n) => n.id === note.id)).toBe(false)
    expect(result.current.historyFor(note.id)).toHaveLength(0)
    expect(loadSnapshots().some((s) => s.noteId === note.id)).toBe(false)
  })

  it('duplicates drawings deeply', () => {
    const { result } = renderHook(() => useNotes())
    const source = createNoteInAct(result, {
      kind: 'drawing',
      title: 'Original',
      drawing: {
        elements: [
          {
            id: 'e1',
            opacity: 1,
            type: 'rect',
            x: 1,
            y: 2,
            w: 10,
            h: 10,
            fill: 'none',
            stroke: '#000',
            strokeWidth: 1,
          },
        ],
      },
    })
    let copyId = ''
    act(() => {
      copyId = result.current.duplicateNote(source.id)?.id ?? ''
    })
    const copy = result.current.notes.find((n) => n.id === copyId)
    expect(copy?.title).toBe('Original copy')
    expect(copy?.id).not.toBe(source.id)
    const copyEl = copy?.drawing?.elements[0]
    if (copyEl?.type === 'rect') copyEl.x = 999
    const origEl = result.current.notes.find((n) => n.id === source.id)?.drawing
      ?.elements[0]
    expect(origEl?.type === 'rect' && origEl.x).toBe(1)
  })

  it('imports by merging on id', () => {
    const { result } = renderHook(() => useNotes())
    const existing = result.current.notes[0]
    let counts = { added: 0, updated: 0 }
    act(() => {
      counts = result.current.importNotes([
        { ...existing, title: 'Renamed via import' },
        makeNote({ id: 'brand-new', title: 'Brand new' }),
      ])
    })
    expect(counts).toEqual({ added: 1, updated: 1 })
    expect(result.current.notes.some((n) => n.title === 'Renamed via import')).toBe(true)
  })
})

describe('sortNotes / filterNotes / collectTags', () => {
  it('sorts pinned first, then newest', () => {
    const a = makeNote({ id: 'a', updatedAt: 100 })
    const b = makeNote({ id: 'b', updatedAt: 300, pinned: true })
    const c = makeNote({ id: 'c', updatedAt: 200 })
    expect(sortNotes([a, b, c]).map((n) => n.id)).toEqual(['b', 'c', 'a'])
  })

  it('filters by tag and query, including drawing text', () => {
    const md = makeNote({ id: 'md', title: 'Trip', content: 'pack bags', tags: ['life'] })
    const drawing = makeNote({
      id: 'dr',
      title: 'Board',
      kind: 'drawing',
      content: '',
      tags: [],
      drawing: {
        elements: [
          { id: 't1', opacity: 1, type: 'text', x: 0, y: 0, text: 'findme', fontSize: 16, fill: '#000' },
        ],
      },
    })
    expect(filterNotes([md, drawing], 'findme', null).map((n) => n.id)).toEqual(['dr'])
    expect(filterNotes([md, drawing], '', 'life').map((n) => n.id)).toEqual(['md'])
    expect(filterNotes([md, drawing], 'PACK', null).map((n) => n.id)).toEqual(['md'])
  })

  it('collects tag counts sorted by frequency', () => {
    const notes = [
      makeNote({ tags: ['x', 'y'] }),
      makeNote({ tags: ['x'] }),
      makeNote({ tags: ['x', 'z'] }),
    ]
    expect(collectTags(notes)).toEqual([
      { tag: 'x', count: 3 },
      { tag: 'y', count: 1 },
      { tag: 'z', count: 1 },
    ])
  })
})
