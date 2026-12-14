import {
  BACKUP_APP,
  BACKUP_VERSION,
  type BackupFile,
  type DrawingData,
  type DrawElement,
  type Note,
  type NoteKind,
  type NoteSnapshot,
  type Pt,
  type Settings,
} from './types'
import { cloneDrawing } from './drawing'
import { uid } from './utils'

export const NOTES_KEY = 'typery.notes.v1'
export const SETTINGS_KEY = 'typery.settings.v1'
export const SELECTED_KEY = 'typery.selected.v1'
export const HISTORY_KEY = 'typery.history.v1'

export const MAX_SNAPSHOTS_PER_NOTE = 25
export const MAX_SNAPSHOTS_TOTAL = 300

// ---------------------------------------------------------------------------
// Low-level JSON persistence (localStorage), quota failures swallowed.
// ---------------------------------------------------------------------------

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJSON(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    // Quota exceeded or storage unavailable — callers surface a toast.
    return false
  }
}

// ---------------------------------------------------------------------------
// Validation / sanitising — untrusted data (storage, imports) always passes
// through here before it touches app state.
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((v): v is string => typeof v === 'string')
}

function finiteNum(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function strOr(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n))
}

function sanitizeStrokeStyle(value: unknown): 'solid' | 'dashed' | 'dotted' {
  return value === 'dashed' || value === 'dotted' ? value : 'solid'
}

function sanitizeSloppiness(value: unknown): 'architect' | 'artist' | 'curved' {
  return value === 'artist' || value === 'curved' ? value : 'architect'
}

function sanitizeKind(value: unknown): NoteKind {
  return value === 'drawing' ? 'drawing' : 'markdown'
}

function sanitizePoints(value: unknown): Pt[] {
  if (!Array.isArray(value)) return []
  const points: Pt[] = []
  for (const p of value) {
    if (!isRecord(p)) continue
    points.push({ x: finiteNum(p.x, 0), y: finiteNum(p.y, 0) })
  }
  return points
}

function sanitizeElement(value: unknown): DrawElement | null {
  if (!isRecord(value)) return null
  const id = typeof value.id === 'string' && value.id ? value.id : uid()
  const opacity = clamp01(finiteNum(value.opacity, 1))
  const strokeWidth = Math.max(0, finiteNum(value.strokeWidth, 2))
  switch (value.type) {
    case 'rect':
    case 'ellipse':
    case 'diamond': {
      const dims = {
        x: finiteNum(value.x, 0),
        y: finiteNum(value.y, 0),
        w: Math.max(0, finiteNum(value.w, 0)),
        h: Math.max(0, finiteNum(value.h, 0)),
        fill: strOr(value.fill, 'none'),
        stroke: strOr(value.stroke, '#1f2937'),
        strokeWidth,
        strokeStyle: sanitizeStrokeStyle(value.strokeStyle),
        sloppiness: sanitizeSloppiness(value.sloppiness),
      }
      if (value.type === 'rect') return { id, opacity, type: 'rect', ...dims }
      if (value.type === 'ellipse') return { id, opacity, type: 'ellipse', ...dims }
      return { id, opacity, type: 'diamond', ...dims }
    }
    case 'line':
    case 'arrow':
    case 'freehand': {
      const points = sanitizePoints(value.points)
      if (points.length < 2) return null
      const stroke = strOr(value.stroke, '#1f2937')
      const strokeStyle = sanitizeStrokeStyle(value.strokeStyle)
      const sloppiness = sanitizeSloppiness(value.sloppiness)
      if (value.type === 'freehand') {
        return { id, opacity, type: 'freehand', points, stroke, strokeWidth, strokeStyle, sloppiness }
      }
      return {
        id,
        opacity,
        type: value.type === 'arrow' ? 'arrow' : 'line',
        points,
        stroke,
        strokeWidth,
        strokeStyle,
        sloppiness,
      }
    }
    case 'text':
      return {
        id,
        opacity,
        type: 'text',
        x: finiteNum(value.x, 0),
        y: finiteNum(value.y, 0),
        text: strOr(value.text, ''),
        fontSize: Math.min(200, Math.max(6, finiteNum(value.fontSize, 20))),
        fill: strOr(value.fill, '#1f2937'),
      }
    case 'table': {
      const rows = Array.isArray(value.rows)
        ? value.rows.map((row) =>
            Array.isArray(row) ? row.map((c) => String(c ?? '')) : [''],
          )
        : []
      if (rows.length === 0 || (rows[0]?.length ?? 0) === 0) return null
      return {
        id,
        opacity,
        type: 'table',
        x: finiteNum(value.x, 0),
        y: finiteNum(value.y, 0),
        rows,
        colW: Math.max(10, finiteNum(value.colW, 120)),
        rowH: Math.max(10, finiteNum(value.rowH, 36)),
        fill: strOr(value.fill, '#ffffff'),
        stroke: strOr(value.stroke, '#64748b'),
        strokeWidth,
        strokeStyle: sanitizeStrokeStyle(value.strokeStyle),
        sloppiness: sanitizeSloppiness(value.sloppiness),
      }
    }
    default:
      return null
  }
}

/** Coerce an unknown value into valid drawing data (never throws). */
export function sanitizeDrawing(value: unknown): DrawingData {
  if (!isRecord(value) || !Array.isArray(value.elements)) return { elements: [] }
  return {
    elements: value.elements
      .map(sanitizeElement)
      .filter((e): e is DrawElement => e !== null),
  }
}

/** Coerce an unknown value into a valid Note, or null if it isn't one. */
export function sanitizeNote(value: unknown): Note | null {
  if (!isRecord(value)) return null
  const now = Date.now()
  const kind = sanitizeKind(value.kind)
  const drawing =
    value.drawing !== undefined ? sanitizeDrawing(value.drawing) : undefined
  return {
    id: typeof value.id === 'string' && value.id ? value.id : uid(),
    title: typeof value.title === 'string' ? value.title : 'Untitled',
    kind,
    content: typeof value.content === 'string' ? value.content : '',
    drawing: kind === 'drawing' ? (drawing ?? { elements: [] }) : drawing,
    tags: stringArray(value.tags),
    pinned: value.pinned === true,
    createdAt: typeof value.createdAt === 'number' ? value.createdAt : now,
    updatedAt: typeof value.updatedAt === 'number' ? value.updatedAt : now,
  }
}

function sanitizeSnapshot(value: unknown): NoteSnapshot | null {
  if (!isRecord(value)) return null
  if (typeof value.noteId !== 'string' || !value.noteId) return null
  return {
    id: typeof value.id === 'string' && value.id ? value.id : uid(),
    noteId: value.noteId,
    title: typeof value.title === 'string' ? value.title : 'Untitled',
    kind: sanitizeKind(value.kind),
    content: typeof value.content === 'string' ? value.content : '',
    drawing:
      value.drawing !== undefined ? sanitizeDrawing(value.drawing) : undefined,
    tags: stringArray(value.tags),
    savedAt: typeof value.savedAt === 'number' ? value.savedAt : Date.now(),
  }
}

// ---------------------------------------------------------------------------
// Notes
// ---------------------------------------------------------------------------

export function loadNotes(): Note[] {
  const raw = readJSON<unknown>(NOTES_KEY, [])
  if (!Array.isArray(raw)) return []
  return raw.map(sanitizeNote).filter((n): n is Note => n !== null)
}

export function saveNotes(notes: Note[]): boolean {
  return writeJSON(NOTES_KEY, notes)
}

// ---------------------------------------------------------------------------
// Settings + selection
// ---------------------------------------------------------------------------

export function loadSettings(): Settings {
  const raw = readJSON<Partial<Settings>>(SETTINGS_KEY, {})
  const theme = raw.theme === 'light' || raw.theme === 'dark' ? raw.theme : 'system'
  return { theme }
}

export function saveSettings(settings: Settings): boolean {
  return writeJSON(SETTINGS_KEY, settings)
}

export function loadSelectedId(): string | null {
  const raw = readJSON<string | null>(SELECTED_KEY, null)
  return typeof raw === 'string' && raw ? raw : null
}

export function saveSelectedId(id: string | null): void {
  writeJSON(SELECTED_KEY, id)
}

// ---------------------------------------------------------------------------
// Version history (snapshots)
// ---------------------------------------------------------------------------

export function loadSnapshots(): NoteSnapshot[] {
  const raw = readJSON<unknown>(HISTORY_KEY, [])
  if (!Array.isArray(raw)) return []
  return raw.map(sanitizeSnapshot).filter((s): s is NoteSnapshot => s !== null)
}

/** Enforce per-note and global caps, newest first. Pure — unit-testable. */
export function pruneSnapshots(snapshots: NoteSnapshot[]): NoteSnapshot[] {
  const sorted = [...snapshots].sort((a, b) => b.savedAt - a.savedAt)
  const perNote = new Map<string, number>()
  const kept: NoteSnapshot[] = []
  for (const snap of sorted) {
    const count = perNote.get(snap.noteId) ?? 0
    if (count >= MAX_SNAPSHOTS_PER_NOTE) continue
    perNote.set(snap.noteId, count + 1)
    kept.push(snap)
  }
  return kept.slice(0, MAX_SNAPSHOTS_TOTAL)
}

/** Append a snapshot of `note` to a list. Pure — unit-testable. */
export function appendSnapshot(
  snapshots: NoteSnapshot[],
  note: Pick<Note, 'id' | 'title' | 'content' | 'tags' | 'kind' | 'drawing'>,
  savedAt = Date.now(),
): NoteSnapshot[] {
  const snapshot: NoteSnapshot = {
    id: uid(),
    noteId: note.id,
    title: note.title,
    kind: note.kind ?? 'markdown',
    content: note.content,
    drawing: note.drawing ? cloneDrawing(note.drawing) : undefined,
    tags: [...note.tags],
    savedAt,
  }
  return pruneSnapshots([...snapshots, snapshot])
}

export function saveSnapshots(snapshots: NoteSnapshot[]): boolean {
  return writeJSON(HISTORY_KEY, pruneSnapshots(snapshots))
}

export function snapshotsForNote(snapshots: NoteSnapshot[], noteId: string): NoteSnapshot[] {
  return snapshots
    .filter((s) => s.noteId === noteId)
    .sort((a, b) => b.savedAt - a.savedAt)
}

// ---------------------------------------------------------------------------
// Backup validation + merge
// ---------------------------------------------------------------------------

/** Validate an unknown parsed JSON value as a Typery backup. Throws on error. */
export function validateBackup(data: unknown): BackupFile {
  if (!isRecord(data)) throw new Error('Not a Typery backup file.')
  if (data.app !== BACKUP_APP) throw new Error('This JSON file is not a Typery backup.')
  if (!Array.isArray(data.notes)) throw new Error('Backup is missing its notes.')
  const notes = data.notes
    .map(sanitizeNote)
    .filter((n): n is Note => n !== null)
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : new Date().toISOString(),
    notes,
  }
}

export interface MergeResult {
  notes: Note[]
  added: number
  updated: number
}

/**
 * Merge imported notes into existing ones, keyed by id.
 * Same id → incoming wins (restore semantics). Pure — unit-testable.
 */
export function mergeNotes(existing: Note[], incoming: Note[]): MergeResult {
  const byId = new Map(existing.map((n) => [n.id, n]))
  let added = 0
  let updated = 0
  for (const note of incoming) {
    if (byId.has(note.id)) updated += 1
    else added += 1
    byId.set(note.id, note)
  }
  return { notes: [...byId.values()], added, updated }
}

// ---------------------------------------------------------------------------
// Misc
// ---------------------------------------------------------------------------

/** Total bytes used by Typery keys in localStorage (approx, UTF-16). */
export function storageUsageBytes(): number {
  let total = 0
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith('typery.')) {
        total += (key.length + (localStorage.getItem(key)?.length ?? 0)) * 2
      }
    }
  } catch {
    /* storage unavailable */
  }
  return total
}
