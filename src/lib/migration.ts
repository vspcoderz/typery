import type { Note } from './types'
import type { Page } from './workspaceTypes'

export type MarkdownConverter = (markdown: string) => unknown[]

/**
 * v1 notes → v2 pages. Markdown conversion is lossy by nature (mermaid
 * fences become code blocks, etc.) — the converter is injected so this
 * stays pure and unit-testable without BlockNote/DOM.
 */
export function migrateLegacyNotes(
  notes: Note[],
  convert: MarkdownConverter,
): Page[] {
  return notes.map((note) => {
    const base: Page = {
      id: note.id,
      title: note.title || 'Untitled',
      icon: note.kind === 'drawing' ? '✏️' : '📄',
      cover: null,
      parentId: null,
      blocks:
        note.kind === 'drawing'
          ? []
          : safeConvert(convert, note.content),
      kind: note.kind === 'drawing' ? 'drawing' : 'page',
      drawing: note.drawing,
      tags: [...note.tags],
      favorite: note.pinned,
      archived: false,
      databaseId: null,
      properties: {},
      completedAt: null,
      createdAt: note.createdAt,
      updatedAt: note.updatedAt,
    }
    return base
  })
}

function safeConvert(convert: MarkdownConverter, markdown: string): unknown[] {
  try {
    const blocks = convert(markdown)
    if (Array.isArray(blocks) && blocks.length > 0) return blocks
  } catch {
    // fall through to plain-text blocks
  }
  const lines = markdown.split('\n').filter((l) => l.trim() !== '')
  if (lines.length === 0) return []
  return lines.map((line) => ({
    type: 'paragraph',
    content: [{ type: 'text', text: line.replace(/^#{1,6}\s+/, '') }],
  }))
}
