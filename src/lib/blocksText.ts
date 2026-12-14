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

function strProp(block: BlockLike, key: string): string {
  const v = block.props?.[key]
  return typeof v === 'string' ? v : ''
}

function blockToMarkdown(block: BlockLike, depth: number): string[] {
  const lines: string[] = []
  const indent = '  '.repeat(depth)
  const text = inlineText(block.content)
  switch (block.type) {
    case 'heading': {
      const level = Number(block.props?.level ?? 1)
      const hashes = '#'.repeat(Math.min(6, Math.max(1, level || 1)))
      lines.push(`${hashes} ${text}`)
      break
    }
    case 'bulletListItem':
      lines.push(`${indent}- ${text}`)
      break
    case 'numberedListItem':
      lines.push(`${indent}1. ${text}`)
      break
    case 'checkListItem': {
      const checked = block.props?.checked === true
      lines.push(`${indent}- [${checked ? 'x' : ' '}] ${text}`)
      break
    }
    case 'quote':
      lines.push(`> ${text}`)
      break
    case 'codeBlock':
      lines.push('```', text, '```')
      break
    case 'divider':
      lines.push('---')
      break
    case 'image': {
      const url = strProp(block, 'url')
      lines.push(`![](${url})`)
      break
    }
    case 'table': {
      const rows = (block.content as { rows?: { cells?: unknown[] }[] } | undefined)?.rows
      if (Array.isArray(rows)) {
        for (const row of rows) {
          const cells = (row.cells ?? []).map((c) => inlineText(c))
          lines.push(`| ${cells.join(' | ')} |`)
        }
      }
      break
    }
    case 'mermaid':
      lines.push('```mermaid', strProp(block, 'code'), '```')
      break
    case 'databaseView':
      lines.push(`[Database: ${strProp(block, 'databaseId')}]`)
      break
    case 'drawingEmbed':
      lines.push(`[Drawing: ${strProp(block, 'label') || 'drawing'}]`)
      break
    default:
      if (text) lines.push(text)
      break
  }
  if (Array.isArray(block.children)) {
    for (const child of block.children as BlockLike[]) {
      lines.push(...blockToMarkdown(child, depth + 1))
    }
  }
  return lines
}

export function blocksToMarkdown(blocks: unknown[]): string {
  if (!Array.isArray(blocks)) return ''
  const lines: string[] = []
  for (const b of blocks as BlockLike[]) lines.push(...blockToMarkdown(b, 0))
  return lines.filter((l) => l.trim() !== '').join('\n\n')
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
