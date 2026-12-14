import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { cloneDrawing, drawingSearchText } from '@/lib/drawing'
import { seedNotes } from '@/lib/seed'
import {
  appendSnapshot,
  loadNotes,
  loadSelectedId,
  loadSnapshots,
  mergeNotes,
  saveNotes,
  saveSelectedId,
  saveSnapshots,
  snapshotsForNote,
} from '@/lib/storage'
import type { Note, NoteSnapshot } from '@/lib/types'
import { uid } from '@/lib/utils'

export type NotePatch = Partial<
  Pick<Note, 'title' | 'kind' | 'content' | 'drawing' | 'tags' | 'pinned'>
>

/** Minimum gap between auto-snapshots for the same note. */
const SNAPSHOT_INTERVAL_MS = 30_000

// ---------------------------------------------------------------------------
// Pure helpers (exported for reuse + tests)
// ---------------------------------------------------------------------------

/** Pinned first, then most recently updated. */
export function sortNotes(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    return b.updatedAt - a.updatedAt
  })
}

/** Filter by active tag and free-text query (title, content, tags). */
export function filterNotes(notes: Note[], query: string, activeTag: string | null): Note[] {
  const q = query.trim().toLowerCase()
  return notes.filter((note) => {
    if (activeTag && !note.tags.includes(activeTag)) return false
    if (!q) return true
    return (
      note.title.toLowerCase().includes(q) ||
      note.content.toLowerCase().includes(q) ||
      drawingSearchText(note.drawing).toLowerCase().includes(q) ||
      note.tags.some((t) => t.toLowerCase().includes(q))
    )
  })
}

export interface TagSummary {
  tag: string
  count: number
}

export function collectTags(notes: Note[]): TagSummary[] {
  const counts = new Map<string, number>()
  for (const note of notes) {
    for (const tag of note.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useNotes() {
  const [notes, setNotes] = useState<Note[]>(() => {
    const loaded = loadNotes()
    if (loaded.length > 0) return loaded
    const seeds = seedNotes()
    saveNotes(seeds)
    return seeds
  })
  const [selectedId, setSelectedId] = useState<string | null>(() => loadSelectedId())
  const [snapshots, setSnapshots] = useState<NoteSnapshot[]>(() => loadSnapshots())

  const notesRef = useRef(notes)
  notesRef.current = notes

  // Lazily seed the snapshot-throttle map from whatever history exists.
  const lastSnapshotRef = useRef<Map<string, number> | null>(null)
  const snapshotTimes = useCallback((): Map<string, number> => {
    if (!lastSnapshotRef.current) {
      const times = new Map<string, number>()
      for (const snap of loadSnapshots()) {
        times.set(snap.noteId, Math.max(times.get(snap.noteId) ?? 0, snap.savedAt))
      }
      lastSnapshotRef.current = times
    }
    return lastSnapshotRef.current
  }, [])

  const sorted = useMemo(() => sortNotes(notes), [notes])

  const selectedNote = useMemo<Note | null>(() => {
    if (sorted.length === 0) return null
    return sorted.find((n) => n.id === selectedId) ?? sorted[0]
  }, [sorted, selectedId])

  // Debounced persistence of the whole library.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!saveNotes(notes)) {
        toast.error('Could not save — browser storage may be full.')
      }
    }, 250)
    return () => clearTimeout(timer)
  }, [notes])

  // Persist resolved selection so reloads reopen the same note.
  useEffect(() => {
    saveSelectedId(selectedNote?.id ?? null)
  }, [selectedNote])

  const pushSnapshot = useCallback(
    (note: Note) => {
      snapshotTimes().set(note.id, Date.now())
      setSnapshots((prev) => {
        const next = appendSnapshot(prev, note)
        saveSnapshots(next)
        return next
      })
    },
    [snapshotTimes],
  )

  const createNote = useCallback((init?: Partial<Note>): Note => {
    const now = Date.now()
    const note: Note = {
      id: uid(),
      title: 'Untitled',
      kind: 'markdown',
      content: '',
      tags: [],
      pinned: false,
      createdAt: now,
      updatedAt: now,
      ...init,
    }
    if (note.kind === 'drawing' && !note.drawing) note.drawing = { elements: [] }
    setNotes((prev) => [note, ...prev])
    setSelectedId(note.id)
    return note
  }, [])

  const updateNote = useCallback(
    (id: string, patch: NotePatch, options?: { snapshot?: boolean }) => {
      const current = notesRef.current.find((n) => n.id === id)
      if (!current) return
      const next: Note = { ...current, ...patch, updatedAt: Date.now() }
      setNotes((prev) => prev.map((n) => (n.id === id ? next : n)))
      const editable =
        patch.content !== undefined ||
        patch.title !== undefined ||
        patch.drawing !== undefined
      const last = snapshotTimes().get(id) ?? 0
      if (
        options?.snapshot !== false &&
        editable &&
        Date.now() - last > SNAPSHOT_INTERVAL_MS
      ) {
        pushSnapshot(next)
      }
    },
    [pushSnapshot, snapshotTimes],
  )

  const deleteNote = useCallback((id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id))
    setSnapshots((prev) => {
      const next = prev.filter((s) => s.noteId !== id)
      saveSnapshots(next)
      return next
    })
    snapshotTimes().delete(id)
  }, [snapshotTimes])

  const duplicateNote = useCallback(
    (id: string): Note | null => {
      const source = notesRef.current.find((n) => n.id === id)
      if (!source) return null
      const now = Date.now()
      const copy: Note = {
        ...source,
        id: uid(),
        title: `${source.title || 'Untitled'} copy`,
        drawing: source.drawing ? cloneDrawing(source.drawing) : undefined,
        tags: [...source.tags],
        createdAt: now,
        updatedAt: now,
      }
      setNotes((prev) => [copy, ...prev])
      setSelectedId(copy.id)
      return copy
    },
    [],
  )

  const restoreSnapshot = useCallback(
    (snapshot: NoteSnapshot) => {
      updateNote(
        snapshot.noteId,
        {
          title: snapshot.title,
          kind: snapshot.kind,
          content: snapshot.content,
          drawing: snapshot.drawing ? cloneDrawing(snapshot.drawing) : undefined,
          tags: [...snapshot.tags],
        },
        { snapshot: false },
      )
    },
    [updateNote],
  )

  /** Merge imported notes by id. Returns counts for toasts. */
  const importNotes = useCallback((incoming: Note[]) => {
    const result = mergeNotes(notesRef.current, incoming)
    setNotes(result.notes)
    return { added: result.added, updated: result.updated }
  }, [])

  /** Manual "save snapshot now" for the history dialog. */
  const snapshotNow = useCallback(
    (noteId: string) => {
      const note = notesRef.current.find((n) => n.id === noteId)
      if (!note) return
      pushSnapshot(note)
      toast.success('Snapshot saved to history.')
    },
    [pushSnapshot],
  )

  const historyFor = useCallback(
    (noteId: string) => snapshotsForNote(snapshots, noteId),
    [snapshots],
  )

  return {
    notes: sorted,
    selectedNote,
    snapshots,
    selectNote: setSelectedId,
    createNote,
    updateNote,
    deleteNote,
    duplicateNote,
    restoreSnapshot,
    importNotes,
    snapshotNow,
    historyFor,
  }
}
