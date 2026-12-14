import JSZip from 'jszip'
import { validateBackup } from './storage'
import { BACKUP_APP, BACKUP_VERSION, type BackupFile, type Note } from './types'
import { downloadBlob, slugify, uid } from './utils'

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

export function buildBackup(notes: Note[]): BackupFile {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    notes,
  }
}

/** Download the full library as a single JSON backup file. */
export function exportBackupJSON(notes: Note[]): void {
  const blob = new Blob([JSON.stringify(buildBackup(notes), null, 2)], {
    type: 'application/json',
  })
  downloadBlob(blob, `typery-backup-${new Date().toISOString().slice(0, 10)}.json`)
}

/** Download one note as a .md file named after its title. */
export function exportNoteMarkdown(note: Note): void {
  const blob = new Blob([formatNoteAsMarkdown(note)], { type: 'text/markdown' })
  downloadBlob(blob, `${slugify(note.title)}.md`)
}

/**
 * Download every note as `<slug>.md` inside a zip, plus the JSON backup.
 * Filename collisions get `-2`, `-3`, … suffixes.
 */
export async function exportAllAsZip(notes: Note[]): Promise<void> {
  const zip = new JSZip()
  const used = new Map<string, number>()
  for (const note of notes) {
    const base = slugify(note.title)
    const count = (used.get(base) ?? 0) + 1
    used.set(base, count)
    const name = count === 1 ? `${base}.md` : `${base}-${count}.md`
    zip.file(name, formatNoteAsMarkdown(note))
  }
  zip.file('typery-backup.json', JSON.stringify(buildBackup(notes), null, 2))
  const blob = await zip.generateAsync({ type: 'blob' })
  downloadBlob(blob, `typery-notes-${new Date().toISOString().slice(0, 10)}.zip`)
}

/**
 * Markdown file body: the note content as-is, prefixed with its title when
 * the content doesn't already start with that heading.
 */
export function formatNoteAsMarkdown(note: Note): string {
  if (note.kind === 'drawing') {
    const title = note.title.trim() || 'Untitled'
    const count = note.drawing?.elements.length ?? 0
    return `# ${title}\n\n> This is a Typery drawing board (${count} elements). Open the JSON backup in Typery to edit it, or export the SVG/PNG from the drawing toolbar.\n`
  }
  const content = note.content.trim()
  const title = note.title.trim()
  if (!title || content.startsWith(`# ${title}`)) return note.content
  return `# ${title}\n\n${note.content}`
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

/** Parse + validate a JSON backup file. Throws with a readable message. */
export async function parseBackupFile(file: File): Promise<Note[]> {
  const text = await file.text()
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('That file is not valid JSON.')
  }
  return validateBackup(data).notes
}

/** First `# Heading` in markdown text, if any. */
export function titleFromMarkdown(content: string): string | null {
  const match = content.match(/^\s{0,3}#\s+(.+?)\s*#*\s*$/m)
  return match ? match[1].trim() : null
}

/** Build a Note from raw markdown text + a fallback filename. */
export function noteFromMarkdown(content: string, filename: string, now = Date.now()): Note {
  const base = filename.replace(/\.(md|markdown|txt)$/i, '').replace(/[-_]+/g, ' ').trim()
  return {
    id: uid(),
    title: titleFromMarkdown(content) ?? (base || 'Untitled'),
    kind: 'markdown',
    content,
    tags: [],
    pinned: false,
    createdAt: now,
    updatedAt: now,
  }
}

/** Read every .md/.txt file into notes. Non-text files are skipped. */
export async function notesFromMarkdownFiles(
  files: Iterable<File>,
  now = Date.now(),
): Promise<Note[]> {
  const notes: Note[] = []
  for (const file of files) {
    if (!/\.(md|markdown|txt)$/i.test(file.name) && file.type !== 'text/markdown') continue
    const text = await file.text()
    notes.push(noteFromMarkdown(text, file.name, now))
  }
  return notes
}

// ---------------------------------------------------------------------------
// Clipboard
// ---------------------------------------------------------------------------

export async function copyToClipboard(text: string): Promise<void> {
  await navigator.clipboard.writeText(text)
}

export async function readClipboard(): Promise<string> {
  return navigator.clipboard.readText()
}
