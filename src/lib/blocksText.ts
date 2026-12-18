/** Extract plain text / Markdown from opaque BlockNote block JSON. Pure. */

interface InlineNode {
  type?: string
  text?: string
  content?: unknown
}

function inlineText(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  let out = ''
  for (const node of content as InlineNode[]) {
    if (typeof node?.text === 'string') {
      out += node.text
    } else if (Array.isArray(node?.content)) {
      out += inlineText(node.content)
    }
  }
  return out
}

interface BlockLike {
  type?: string
  props?: Record<string, unknown>
  content?: unknown
  children?: unknown[]
}

/**
 * One emitted line. `tight` joins it to the previous line with a single `\n`
 * (table rows, list nesting, fenced code) instead of a blank line.
 */
interface MdLine {
  text: string
  tight?: boolean
}

function strProp(block: BlockLike, key: string): string {
  const v = block.props?.[key]
  return typeof v === 'string' ? v : ''
}

/** Children of these blocks stay attached to their parent line. */
const TIGHT_PARENTS: Record<string, true> = {
  bulletListItem: true,
  numberedListItem: true,
  checkListItem: true,
  table: true,
}

function blockToMarkdown(block: BlockLike, depth: number): MdLine[] {
  const lines: MdLine[] = []
  const indent = '  '.repeat(depth)
  const text = inlineText(block.content)
  switch (block.type) {
    case 'heading': {
      const level = Number(block.props?.level ?? 1)
      const hashes = '#'.repeat(Math.min(6, Math.max(1, level || 1)))
      lines.push({ text: `${hashes} ${text}` })
      break
    }
    case 'bulletListItem':
      lines.push({ text: `${indent}- ${text}` })
      break
    case 'numberedListItem':
      lines.push({ text: `${indent}1. ${text}` })
      break
    case 'checkListItem': {
      const checked = block.props?.checked === true
      lines.push({ text: `${indent}- [${checked ? 'x' : ' '}] ${text}` })
      break
    }
    case 'quote':
      lines.push({ text: `> ${text}` })
      break
    case 'codeBlock': {
      const lang = strProp(block, 'language')
      const fence = text.includes('```') ? '````' : '```'
      lines.push(
        { text: `${fence}${lang && lang !== 'text' ? lang : ''}` },
        { text, tight: true },
        { text: fence, tight: true },
      )
      break
    }
    case 'divider':
      lines.push({ text: '---' })
      break
    case 'image': {
      const url = strProp(block, 'url')
      const alt = strProp(block, 'caption') || strProp(block, 'name')
      lines.push({ text: url ? `![${alt}](${url})` : alt })
      break
    }
    case 'table': {
      const rows = (block.content as { rows?: { cells?: unknown[] }[] } | undefined)?.rows
      if (Array.isArray(rows) && rows.length > 0) {
        rows.forEach((row, i) => {
          const cells = (row.cells ?? []).map((c) => inlineText(c))
          lines.push({ text: `| ${cells.join(' | ')} |`, tight: i > 0 })
          if (i === 0) {
            lines.push({ text: `| ${cells.map(() => '---').join(' | ')} |`, tight: true })
          }
        })
      }
      break
    }
    case 'mermaid':
      lines.push(
        { text: '```mermaid' },
        { text: strProp(block, 'code'), tight: true },
        { text: '```', tight: true },
      )
      break
    case 'databaseView':
      lines.push({ text: `[Database: ${strProp(block, 'databaseId')}]` })
      break
    case 'drawingEmbed':
      lines.push({ text: `[Drawing: ${strProp(block, 'label') || 'drawing'}]` })
      break
    default:
      if (text) lines.push({ text })
      break
  }
  if (Array.isArray(block.children) && block.children.length > 0) {
    const tightChildren = TIGHT_PARENTS[block.type ?? ''] === true
    for (const child of block.children as BlockLike[]) {
      const childLines = blockToMarkdown(child, depth + 1)
      for (const [i, line] of childLines.entries()) {
        lines.push(i === 0 && tightChildren ? { ...line, tight: true } : line)
      }
    }
  }
  return lines
}

export function blocksToMarkdown(blocks: unknown[]): string {
  if (!Array.isArray(blocks)) return ''
  const lines: MdLine[] = []
  for (const b of blocks as BlockLike[]) lines.push(...blockToMarkdown(b, 0))
  let out = ''
  for (const line of lines) {
    if (!line.text.trim()) continue
    out += out === '' ? line.text : `${line.tight ? '\n' : '\n\n'}${line.text}`
  }
  return out
}

export function blocksToText(blocks: unknown[]): string {
  return blocksToMarkdown(blocks).replace(/[#>*`]/g, ' ').replace(/\s+/g, ' ').trim()
}

export function pageSearchText(page: {
  title: string
  tags: string[]
  blocks: unknown[]
}): string {
  return `${page.title} ${page.tags.join(' ')} ${blocksToText(page.blocks)}`.toLowerCase()
}
