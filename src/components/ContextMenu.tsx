import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  Check,
  Copy,
  Database,
  FilePlus2,
  Link,
  PenLine,
  Plus,
  Star,
  StarOff,
  Trash2,
} from '@/lib/icons'
import type { WorkspaceApi } from '@/hooks/useWorkspace'
import { dateKey } from '@/lib/productivity'
import { cn } from '@/lib/utils'

interface MenuItem {
  key: string
  label: string
  icon?: React.ReactNode
  destructive?: boolean
  separator?: boolean
  run: () => void
}

type ContextKind = 'page' | 'database' | 'task' | 'widget'

interface OpenState {
  x: number
  y: number
  kind: ContextKind | null
  id: string | null
}

function copyText(text: string, label: string) {
  navigator.clipboard
    .writeText(text)
    .then(() => toast.success(`${label} copied`))
    .catch(() => toast.error('Could not copy to clipboard.'))
}

export function dispatchEditWidget(id: string) {
  window.dispatchEvent(new CustomEvent('typery:edit-widget', { detail: id }))
}

interface ContextMenuProps {
  workspace: WorkspaceApi
  navigate: (hash: string) => void
}

export function AppContextMenu({ workspace, navigate }: ContextMenuProps) {
  const [open, setOpen] = useState<OpenState | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onContext = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      // Keep the native menu inside editable surfaces (editor, inputs).
      if (target.closest('input, textarea, select, [contenteditable="true"]')) return
      const el = target.closest<HTMLElement>('[data-context-kind]')
      const kind = (el?.dataset.contextKind as ContextKind | undefined) ?? null
      e.preventDefault()
      const width = 240
      const heightEstimate = 320
      setOpen({
        x: Math.min(e.clientX, window.innerWidth - width - 8),
        y: Math.min(e.clientY, window.innerHeight - heightEstimate - 8),
        kind,
        id: el?.dataset.contextId ?? null,
      })
    }
    const onClose = () => setOpen(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null)
    }
    document.addEventListener('contextmenu', onContext)
    document.addEventListener('mousedown', onClose)
    window.addEventListener('resize', onClose)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('contextmenu', onContext)
      document.removeEventListener('mousedown', onClose)
      window.removeEventListener('resize', onClose)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  useEffect(() => {
    if (open) menuRef.current?.focus()
  }, [open])

  if (!open) return null

  const { kind, id } = open
  const items: MenuItem[] = []
  const sep = (key: string): MenuItem => ({ key, label: '', separator: true, run: () => {} })
  const linkFor = (hash: string) => `${window.location.origin}${window.location.pathname}${hash}`

  const page = id ? workspace.pages.find((p) => p.id === id) ?? null : null
  const database = id ? workspace.databases.find((d) => d.id === id) ?? null : null
  const customWidget = id
    ? workspace.productivity.customWidgets.find((w) => w.id === id) ?? null
    : null

  if (kind === 'page' && page) {
    const archived = page.archived
    items.push(
      {
        key: 'open',
        label: archived ? 'Restore page' : 'Open page',
        icon: <FilePlus2 className="size-4" />,
        run: () => {
          if (archived) {
            workspace.restorePage(page.id)
            toast.success('Page restored.')
          } else navigate(`#/page/${page.id}`)
        },
      },
      {
        key: 'tab',
        label: 'Open in new tab',
        icon: <Link className="size-4" />,
        run: () => window.open(linkFor(`#/page/${page.id}`), '_blank'),
      },
      {
        key: 'copy',
        label: 'Copy link',
        icon: <Copy className="size-4" />,
        run: () => copyText(linkFor(`#/page/${page.id}`), 'Link'),
      },
      {
        key: 'fav',
        label: page.favorite ? 'Remove from favorites' : 'Add to favorites',
        icon: page.favorite ? <StarOff className="size-4" /> : <Star className="size-4" />,
        run: () => workspace.updatePage(page.id, { favorite: !page.favorite }),
      },
      {
        key: 'dup',
        label: 'Duplicate page',
        icon: <Copy className="size-4" />,
        run: () => {
          const copy = workspace.duplicatePage(page.id)
          if (copy) toast.success(`Duplicated as "${copy.title}".`)
        },
      },
      sep('s1'),
      archived
        ? {
            key: 'del',
            label: 'Delete permanently',
            icon: <Trash2 className="size-4" />,
            destructive: true,
            run: () => {
              workspace.deletePagePermanent(page.id)
              toast.success('Deleted permanently.')
            },
          }
        : {
            key: 'trash',
            label: 'Move to trash',
            icon: <Trash2 className="size-4" />,
            destructive: true,
            run: () => {
              workspace.archivePage(page.id)
              toast.success('Moved to trash.')
            },
          },
    )
  } else if (kind === 'database' && database) {
    items.push(
      {
        key: 'open',
        label: 'Open database',
        icon: <Database className="size-4" />,
        run: () => navigate(`#/db/${database.id}`),
      },
      {
        key: 'row',
        label: 'New row',
        icon: <Plus className="size-4" />,
        run: () => {
          const row = workspace.addRow(database.id, {})
          navigate(`#/page/${row.id}`)
        },
      },
      {
        key: 'copy',
        label: 'Copy link',
        icon: <Copy className="size-4" />,
        run: () => copyText(linkFor(`#/db/${database.id}`), 'Link'),
      },
      sep('s1'),
      {
        key: 'del',
        label: 'Delete database',
        icon: <Trash2 className="size-4" />,
        destructive: true,
        run: () => {
          workspace.deleteDatabase(database.id)
          if (window.location.hash === `#/db/${database.id}`) navigate('#/dashboard')
          toast.success('Database deleted.')
        },
      },
    )
  } else if (kind === 'task' && page) {
    const db = workspace.databases.find((d) => d.id === page.databaseId) ?? null
    const statusProp = db?.schema.find((s) => s.type === 'status') ?? null
    const done = statusProp != null && page.properties[statusProp.id] === 'Done'
    items.push(
      {
        key: 'open',
        label: 'Open task',
        icon: <FilePlus2 className="size-4" />,
        run: () => navigate(`#/page/${page.id}`),
      },
      ...(statusProp
        ? [
            {
              key: 'done',
              label: done ? 'Mark not started' : 'Mark done',
              icon: <Check className="size-4" />,
              run: () =>
                workspace.updateCell(page.id, statusProp.id, done ? 'Not started' : 'Done'),
            } satisfies MenuItem,
          ]
        : []),
      {
        key: 'due',
        label: 'Due today',
        icon: <Check className="size-4" />,
        run: () => {
          const due = db?.schema.find((s) => s.type === 'date')
          if (due) workspace.updateCell(page.id, due.id, dateKey())
        },
      },
      {
        key: 'copy',
        label: 'Copy link',
        icon: <Copy className="size-4" />,
        run: () => copyText(linkFor(`#/page/${page.id}`), 'Link'),
      },
      sep('s1'),
      {
        key: 'trash',
        label: 'Move to trash',
        icon: <Trash2 className="size-4" />,
        destructive: true,
        run: () => {
          workspace.archivePage(page.id)
          toast.success('Moved to trash.')
        },
      },
    )
  } else if (kind === 'widget' && id) {
    if (customWidget) {
      items.push(
        {
          key: 'edit',
          label: 'Edit widget',
          icon: <PenLine className="size-4" />,
          run: () => {
            navigate('#/dashboard')
            setTimeout(() => dispatchEditWidget(customWidget.id), 60)
          },
        },
        sep('s1'),
        {
          key: 'del',
          label: 'Delete widget',
          icon: <Trash2 className="size-4" />,
          destructive: true,
          run: () => {
            workspace.deleteCustomWidget(customWidget.id)
            workspace.setWidgetOrder(
              workspace.productivity.widgetOrder.filter((x) => x !== customWidget.id),
            )
            toast.success('Widget deleted.')
          },
        },
      )
    } else {
      items.push({
        key: 'hide',
        label: 'Hide widget',
        icon: <Trash2 className="size-4" />,
        destructive: true,
        run: () => {
          workspace.setWidgets(workspace.productivity.widgets.filter((w) => w !== id))
          toast.success('Widget hidden. Re-add it from the widgets drawer.')
        },
      })
    }
  }

  // Generic actions available anywhere.
  items.push(
    sep('g0'),
    {
      key: 'new-page',
      label: 'New page',
      icon: <Plus className="size-4" />,
      run: () => {
        const p = workspace.createPage()
        navigate(`#/page/${p.id}`)
      },
    },
    {
      key: 'copy-link',
      label: 'Copy link to here',
      icon: <Copy className="size-4" />,
      run: () => copyText(linkFor(window.location.hash || '#/dashboard'), 'Link'),
    },
  )

  return (
    <div
      ref={menuRef}
      tabIndex={-1}
      role="menu"
      aria-label="Context menu"
      data-testid="context-menu"
      className="fixed z-[100] w-60 overflow-hidden rounded-xl bg-popover p-1 text-sm text-popover-foreground outline-none"
      style={{
        left: open.x,
        top: open.y,
        boxShadow: '0 12px 32px rgb(0 0 0 / 0.22), 0 2px 6px rgb(0 0 0 / 0.12)',
        border: '1px solid color-mix(in oklch, var(--border) 70%, transparent)',
      }}
      onMouseDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item) =>
        item.separator ? (
          <hr key={item.key} className="my-1 border-t border-border/60" />
        ) : (
          <button
            key={item.key}
            type="button"
            role="menuitem"
            className={cn(
              'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left',
              item.destructive
                ? 'text-destructive hover:bg-destructive/10'
                : 'hover:bg-accent',
            )}
            onClick={() => {
              setOpen(null)
              item.run()
            }}
          >
            <span className="shrink-0">{item.icon}</span>
            <span className="truncate">{item.label}</span>
          </button>
        ),
      )}
    </div>
  )
}
