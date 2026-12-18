import { useEffect, useRef, useState } from 'react'
import { BlockNoteSchema, defaultBlockSpecs } from '@blocknote/core'
import { createReactBlockSpec } from '@blocknote/react'
import { Database, PenTool, Workflow } from '@/lib/icons'
import { MermaidBlock } from '@/components/MermaidBlock'
import { loadDatabases, loadPages } from '@/lib/workspaceStorage'
import { cn } from '@/lib/utils'

function useIsDark(): boolean {
  const [dark, setDark] = useState(() =>
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : false,
  )
  useEffect(() => {
    const el = document.documentElement
    const observer = new MutationObserver(() =>
      setDark(el.classList.contains('dark')),
    )
    observer.observe(el, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])
  return dark
}

const MermaidSpec = createReactBlockSpec(
  {
    type: 'mermaid',
    propSchema: {
      code: { default: 'flowchart TD\n  A[Start] --> B[Done]' },
    },
    content: 'none',
  },
  {
    render: ({ block, editor }) => {
      const dark = useIsDark()
      const [editing, setEditing] = useState(false)
      const [draft, setDraft] = useState<string>(block.props.code ?? '')
      const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
      const code = typeof block.props.code === 'string' ? block.props.code : draft

      const commit = (value: string) => {
        clearTimeout(timer.current)
        timer.current = setTimeout(() => {
          // The block can be deleted while the debounce is still pending.
          if (editor.getBlock(block.id)) {
            editor.updateBlock(block, { props: { code: value } })
          }
        }, 300)
      }
      useEffect(() => () => clearTimeout(timer.current), [])

      return (
        <div className="w-full" data-testid="mermaid-block">
          <div className="mb-1 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Workflow className="size-3.5" /> Mermaid diagram
            </span>
            <button
              type="button"
              className="rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent"
              onClick={() => {
                setDraft(code)
                setEditing((v) => !v)
              }}
            >
              {editing ? 'Preview' : 'Edit source'}
            </button>
          </div>
          {editing ? (
            <textarea
              value={draft}
              aria-label="Mermaid source"
              rows={5}
              className="w-full rounded-md border bg-transparent p-2 font-mono text-sm outline-none focus:border-ring"
              onChange={(e) => {
                setDraft(e.target.value)
                commit(e.target.value)
              }}
            />
          ) : (
            <MermaidBlock chart={code} dark={dark} />
          )}
        </div>
      )
    },
  },
)

const DatabaseViewSpec = createReactBlockSpec(
  {
    type: 'databaseView',
    propSchema: {
      databaseId: { default: '' },
    },
    content: 'none',
  },
  {
    render: ({ block }) => {
      const databaseId =
        typeof block.props.databaseId === 'string' ? block.props.databaseId : ''
      const db = loadDatabases().find((d) => d.id === databaseId)
      const rows = loadPages()
        ?.filter((p) => p.databaseId === databaseId && !p.archived)
        .slice(0, 5)
      return (
        <div
          className="w-full rounded-lg border border-border/60 bg-card p-3 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_8px_24px_-12px_rgb(0_0_0/0.15)]"
          data-testid="database-view-block"
        >
          <button
            type="button"
            className="flex items-center gap-1.5 text-sm font-semibold hover:underline"
            onClick={() => {
              window.location.hash = `#/db/${databaseId}`
            }}
          >
            <Database className="size-4" />
            {db?.title ?? 'Database'}
          </button>
          {rows?.length ? (
            <ul className="mt-2 space-y-1 text-sm">
              {rows.map((r) => (
                <li key={r.id} className="flex items-center gap-2">
                  <span>{r.icon}</span>
                  <span className="truncate">{r.title || 'Untitled'}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">
              {db ? 'No rows yet — open the database to add some.' : 'Database not found.'}
            </p>
          )}
        </div>
      )
    },
  },
)

const DrawingEmbedSpec = createReactBlockSpec(
  {
    type: 'drawingEmbed',
    propSchema: {
      label: { default: 'Drawing board' },
      pageId: { default: '' },
    },
    content: 'none',
  },
  {
    render: ({ block }) => {
      const pageId = typeof block.props.pageId === 'string' ? block.props.pageId : ''
      const label =
        typeof block.props.label === 'string' && block.props.label
          ? block.props.label
          : 'Drawing board'
      return (
        <div
          className={cn(
            'flex w-full items-center gap-3 rounded-lg border border-dashed bg-muted/30 p-4',
          )}
          data-testid="drawing-embed-block"
        >
          <PenTool className="size-6 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{label}</p>
            <p className="text-xs text-muted-foreground">
              {pageId ? 'Open the drawing page to edit.' : 'Link a drawing page to embed it here.'}
            </p>
          </div>
          {pageId && (
            <button
              type="button"
              className="shrink-0 rounded-md border px-2 py-1 text-xs hover:bg-accent"
              onClick={() => {
                window.location.hash = `#/page/${pageId}`
              }}
            >
              Open
            </button>
          )}
        </div>
      )
    },
  },
)

export const typerySchema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    mermaid: MermaidSpec(),
    databaseView: DatabaseViewSpec(),
    drawingEmbed: DrawingEmbedSpec(),
  },
})

export { Database, PenTool, Workflow }
