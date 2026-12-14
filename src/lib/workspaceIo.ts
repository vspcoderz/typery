import JSZip from 'jszip'
import { blocksToMarkdown } from './blocksText'
import { validateBackup } from './storage'
import type { Note } from './types'
import type { BackupV2, Page, WorkspaceSettings, Database, Productivity } from './workspaceTypes'
import { buildBackupV2, validateBackupV2 } from './workspaceStorage'
import { downloadBlob, slugify } from './utils'

export type ParsedBackup =
  | { kind: 'v2'; data: BackupV2 }
  | { kind: 'v1'; notes: Note[] }

export async function parseAnyBackupFile(file: File): Promise<ParsedBackup> {
  const text = await file.text()
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('That file is not valid JSON.')
  }
  if (typeof data === 'object' && data !== null && (data as { version?: unknown }).version === 2) {
    return { kind: 'v2', data: validateBackupV2(data) }
  }
  // v1 legacy backup
  const notes = validateBackup(data).notes
  return { kind: 'v1', notes }
}

/** Re-exported for App: throws with readable message if invalid. */
export { validateBackup }

export function exportBackupV2(
  pages: Page[],
  databases: Database[],
  productivity: Productivity,
  settings: WorkspaceSettings,
): void {
  const backup = buildBackupV2(pages, databases, productivity, settings)
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
  downloadBlob(blob, `typery-backup-${new Date().toISOString().slice(0, 10)}.json`)
}

export function formatPageAsMarkdown(page: Page): string {
  const title = page.title.trim() || 'Untitled'
  if (page.kind === 'drawing') {
    return `# ${title}\n\n> Typery drawing board (${page.drawing?.elements.length ?? 0} elements). Open the Typery backup to edit it.\n`
  }
  const body = blocksToMarkdown(page.blocks)
  return body ? `# ${title}\n\n${body}\n` : `# ${title}\n`
}

export function exportPageMarkdown(page: Page): void {
  const blob = new Blob([formatPageAsMarkdown(page)], { type: 'text/markdown' })
  downloadBlob(blob, `${slugify(page.title || 'untitled')}.md`)
}

export async function exportWorkspaceZip(
  pages: Page[],
  databases: Database[],
  productivity: Productivity,
  settings: WorkspaceSettings,
): Promise<void> {
  const zip = new JSZip()
  const used = new Map<string, number>()
  for (const page of pages.filter((p) => !p.archived)) {
    const base = slugify(page.title || 'untitled')
    const count = (used.get(base) ?? 0) + 1
    used.set(base, count)
    zip.file(count === 1 ? `${base}.md` : `${base}-${count}.md`, formatPageAsMarkdown(page))
  }
  zip.file('typery-backup.json', JSON.stringify(buildBackupV2(pages, databases, productivity, settings), null, 2))
  const blob = await zip.generateAsync({ type: 'blob' })
  downloadBlob(blob, `typery-workspace-${new Date().toISOString().slice(0, 10)}.zip`)
}
