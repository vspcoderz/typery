import type { Note } from '@/lib/types'

let counter = 0

/** Deterministic-ish Note factory for tests. */
export function makeNote(patch: Partial<Note> = {}): Note {
  counter += 1
  const now = 1_700_000_000_000 + counter * 1000
  return {
    id: `note-${counter}`,
    title: `Note ${counter}`,
    kind: 'markdown',
    content: '',
    tags: [],
    pinned: false,
    createdAt: now,
    updatedAt: now,
    ...patch,
  }
}
