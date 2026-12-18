import { useEffect, useRef, useState } from 'react'
import { History, ImagePlus, Star, StarOff, SmilePlus } from '@/lib/icons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DrawingCanvas } from '@/components/DrawingCanvas'
import { PageEditor } from '@/components/blocks/PageEditor'
import { EditorErrorBoundary } from '@/components/blocks/EditorErrorBoundary'
import { TagInput } from '@/components/TagInput'
import { CellEditor } from '@/components/database/CellEditor'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { WorkspaceApi } from '@/hooks/useWorkspace'
import { formatRelative, formatTimestamp } from '@/lib/utils'
import type { Page } from '@/lib/workspaceTypes'
import { toast } from 'sonner'

const EMOJIS = ['📄', '📝', '✅', '🎯', '🚀', '📚', '💡', '🔥', '⭐', '🏠', '💼', '🎨', '📅', '🧠', '❤️', '🌱', '✏️', '🗃️', '👋', '📌']
const COVERS = [
  'linear-gradient(120deg,#a5b4fc,#f0abfc)',
  'linear-gradient(120deg,#6ee7b7,#67e8f9)',
  'linear-gradient(120deg,#fcd34d,#fca5a5)',
  'linear-gradient(120deg,#93c5fd,#c4b5fd)',
]

interface PageViewProps {
  workspace: WorkspaceApi
  page: Page
  dark: boolean
  navigate: (hash: string) => void
}

export function PageView({ workspace, page, dark, navigate }: PageViewProps) {
  const [historyOpen, setHistoryOpen] = useState(false)
  const [iconOpen, setIconOpen] = useState(false)
  const [coverOpen, setCoverOpen] = useState(false)
  const iconRef = useRef<HTMLDivElement | null>(null)
  const coverRef = useRef<HTMLDivElement | null>(null)

  // Dismiss the icon/cover pickers on outside click or Escape.
  useEffect(() => {
    if (!iconOpen && !coverOpen) return
    const onPointerDown = (e: PointerEvent) => {
      const el = e.target instanceof HTMLElement ? e.target : null
      if (iconOpen && !(iconRef.current?.contains(el) || el?.closest('[data-icon-toggle]'))) {
        setIconOpen(false)
      }
      if (coverOpen && !(coverRef.current?.contains(el) || el?.closest('[data-cover-toggle]'))) {
        setCoverOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setIconOpen(false)
      setCoverOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [iconOpen, coverOpen])
  const now = Date.now()
  const database = page.databaseId
    ? workspace.databases.find((d) => d.id === page.databaseId) ?? null
    : null
  const parent = page.parentId ? workspace.pages.find((p) => p.id === page.parentId) ?? null : null
  const snapshots = workspace.historyFor(page.id)

  const createChildPage = () => {
    const child = workspace.createPage({ parentId: page.id })
    navigate(`#/page/${child.id}`)
    return child
  }

  const createDrawingPage = () => {
    const drawing = workspace.createPage({ kind: 'drawing', parentId: page.id })
    navigate(`#/page/${drawing.id}`)
    return drawing
  }

  const createDatabaseAndOpen = () => {
    const db = workspace.createDatabase({ parentId: page.id })
    navigate(`#/db/${db.id}`)
    return db
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {/* Cover */}
      {page.cover && (
        <div
          className="relative h-44 shrink-0 sm:h-56"
          style={
            page.cover.startsWith('linear-gradient')
              ? { background: page.cover }
              : undefined
          }
        >
          {!page.cover.startsWith('linear-gradient') && (
            <img src={page.cover} alt="" className="h-full w-full object-cover" />
          )}
        </div>
      )}

      <div className="mx-auto w-full max-w-3xl px-5 pb-24 sm:px-8">
        {/* Icon + actions */}
        <div className={page.cover ? '-mt-8 mb-2 relative z-10' : 'mt-10 mb-2'}>
          <div className="flex items-start gap-2">
            <button
              type="button"
              data-icon-toggle
              aria-label="Change page icon"
              title="Change icon"
              onClick={() => setIconOpen((v) => !v)}
              className="text-6xl leading-none hover:opacity-80"
            >
              {page.icon}
            </button>
            <div className="ml-auto flex gap-1 pt-2">
              <Button variant="ghost" size="icon-sm" aria-label={page.favorite ? 'Remove from favorites' : 'Add to favorites'} onClick={() => workspace.updatePage(page.id, { favorite: !page.favorite })}>
                {page.favorite ? <StarOff /> : <Star />}
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Version history" onClick={() => setHistoryOpen(true)}>
                <History />
              </Button>
            </div>
          </div>
          {iconOpen && (
            <div ref={iconRef} className="mt-2 flex max-w-sm flex-wrap gap-1 rounded-lg border bg-popover p-2 shadow-md">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  aria-label={`Icon ${e}`}
                  className="rounded-md p-1.5 text-2xl hover:bg-accent"
                  onClick={() => {
                    workspace.updatePage(page.id, { icon: e })
                    setIconOpen(false)
                  }}
                >
                  {e}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Add icon/cover hover actions */}
        <div className="mb-1 flex gap-1 text-xs text-muted-foreground">
          <button type="button" data-icon-toggle className="flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-accent hover:text-foreground" onClick={() => setIconOpen((v) => !v)}>
            <SmilePlus className="size-3.5" /> Add icon
          </button>
          <button type="button" data-cover-toggle className="flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-accent hover:text-foreground" onClick={() => setCoverOpen((v) => !v)}>
            <ImagePlus className="size-3.5" /> Add cover
          </button>
          {page.cover && (
            <button type="button" className="rounded px-1.5 py-0.5 hover:bg-accent hover:text-foreground" onClick={() => workspace.updatePage(page.id, { cover: null })}>
              Remove cover
            </button>
          )}
        </div>
        {coverOpen && (
          <div ref={coverRef} className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border bg-popover p-2 shadow-sm">
            {COVERS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label="Gradient cover"
                className="h-10 w-20 rounded-md border"
                style={{ background: c }}
                onClick={() => {
                  workspace.updatePage(page.id, { cover: c })
                  setCoverOpen(false)
                }}
              />
            ))}
            <Input
              placeholder="Image URL…"
              aria-label="Cover image URL"
              className="w-52"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const v = (e.target as HTMLInputElement).value.trim()
                  if (v) {
                    workspace.updatePage(page.id, { cover: v })
                    setCoverOpen(false)
                  }
                }
              }}
            />
          </div>
        )}

        {parent && (
          <button
            type="button"
            className="mb-1 text-sm text-muted-foreground hover:text-foreground hover:underline"
            onClick={() => navigate(`#/page/${parent.id}`)}
          >
            ← {parent.title || 'Untitled'}
          </button>
        )}

        <Input
          value={page.title}
          aria-label="Page title"
          placeholder="Untitled"
          onChange={(e) => workspace.updatePage(page.id, { title: e.target.value })}
          className="h-auto border-transparent bg-transparent py-2 text-4xl font-bold shadow-none focus-visible:border-transparent"
        />

        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>Edited {formatRelative(page.updatedAt, now)}</span>
          <span>Created {formatTimestamp(page.createdAt)}</span>
          <TagInput
            tags={page.tags}
            onChange={(tags) => workspace.updatePage(page.id, { tags })}
            className="min-w-40 flex-1"
          />
        </div>

        {/* DB row properties */}
        {database && page.databaseId && (
          <div className="mt-4 overflow-hidden rounded-lg border">
            {database.schema.map((prop) => (
              <div key={prop.id} className="flex items-center border-b last:border-0">
                <span className="w-36 shrink-0 bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                  {prop.name}
                </span>
                <span className="min-w-0 flex-1 px-2">
                  <CellEditor
                    property={prop}
                    value={page.properties[prop.id] ?? null}
                    onChange={(v) => workspace.updateCell(page.id, prop.id, v)}
                  />
                </span>
              </div>
            ))}
            <button
              type="button"
              className="w-full px-3 py-2 text-left text-sm text-primary hover:bg-accent/60"
              onClick={() => navigate(`#/db/${database.id}`)}
            >
              Open in {database.icon} {database.title} →
            </button>
          </div>
        )}

        {/* Body */}
        {page.kind === 'drawing' ? (
          <div className="mt-4 h-[60vh] overflow-hidden rounded-lg border">
            <DrawingCanvas
              key={page.id}
              title={page.title}
              elements={page.drawing?.elements ?? []}
              onChange={(els) => workspace.updatePage(page.id, { drawing: { elements: els } })}
              dark={dark}
            />
          </div>
        ) : (
          <div className="mt-2">
            <EditorErrorBoundary
              key={page.id}
              onReset={() => workspace.updatePage(page.id, { blocks: [] }, { snapshot: false })}
            >
              <PageEditor
                key={`${page.id}-${dark ? 'd' : 'l'}`}
                pageId={page.id}
                initialBlocks={page.blocks}
                dark={dark}
                databases={workspace.databases}
                onChange={(blocks) => workspace.updatePage(page.id, { blocks })}
                onCreateDatabase={createDatabaseAndOpen}
                onOpenDrawingPage={createDrawingPage}
              />
            </EditorErrorBoundary>
            <button
              type="button"
              className="mt-3 text-sm text-muted-foreground hover:text-foreground"
              onClick={createChildPage}
            >
              + Add sub-page
            </button>
          </div>
        )}
      </div>

      {/* History */}
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Version history</DialogTitle>
            <DialogDescription>
              Snapshots of “{page.title || 'Untitled'}”. Auto-saved while editing (capped 25 per page).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Button
              variant="outline"
              className="w-full"
              onClick={() => workspace.snapshotNow(page.id)}
            >
              Save snapshot now
            </Button>
            {snapshots.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">No snapshots yet.</p>
            ) : (
              snapshots.map((s) => (
                <div
                  key={s.id}
                  data-testid="history-entry"
                  className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm"
                >
                  <span className="min-w-0 flex-1 truncate">
                    {s.title || 'Untitled'} · {formatRelative(s.savedAt, now)}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatTimestamp(s.savedAt)}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      workspace.restoreSnapshot(s)
                      setHistoryOpen(false)
                      toast.success('Snapshot restored.')
                    }}
                  >
                    Restore
                  </Button>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
