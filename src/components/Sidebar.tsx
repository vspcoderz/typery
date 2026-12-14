import { useRef, type RefObject } from 'react'
import {
  Check,
  ChevronDown,
  ClipboardPaste,
  Download,
  FileArchive,
  FileJson,
  FileText,
  FileUp,
  HardDrive,
  Moon,
  Monitor,
  Pin,
  PenTool,
  Plus,
  Search,
  Sun,
  Upload,
  X,
} from '@/lib/icons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import type { TagSummary } from '@/hooks/useNotes'
import type { Note, NoteKind, ThemeSetting } from '@/lib/types'
import { cn, formatBytes, formatRelative } from '@/lib/utils'

export interface SidebarProps {
  /** Notes after search/tag filtering, in display order. */
  notes: Note[]
  totalCount: number
  selectedId: string | null
  onSelect: (id: string) => void
  onCreate: (kind: NoteKind) => void
  query: string
  onQueryChange: (query: string) => void
  searchRef?: RefObject<HTMLInputElement | null>
  activeTag: string | null
  onTagChange: (tag: string | null) => void
  tags: TagSummary[]
  themeSetting: ThemeSetting
  onThemeChange: (theme: ThemeSetting) => void
  onImportBackup: (file: File) => void
  onImportMarkdown: (files: FileList) => void
  onExportBackup: () => void
  onExportZip: () => void
  onPasteFromClipboard: () => void
  storageBytes: number
  mobileOpen: boolean
  onCloseMobile: () => void
}

/** One-line plain-text preview of a note's content for list rows. */
function snippet(content: string): string {
  const lines = content
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('```'))
  return lines
    .join(' ')
    .replace(/[#>*|[\]()!`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140)
}

export function Sidebar(props: SidebarProps) {
  const {
    notes,
    totalCount,
    selectedId,
    onSelect,
    onCreate,
    query,
    onQueryChange,
    searchRef,
    activeTag,
    onTagChange,
    tags,
    themeSetting,
    onThemeChange,
    onImportBackup,
    onImportMarkdown,
    onExportBackup,
    onExportZip,
    onPasteFromClipboard,
    storageBytes,
    mobileOpen,
    onCloseMobile,
  } = props

  const backupInputRef = useRef<HTMLInputElement>(null)
  const markdownInputRef = useRef<HTMLInputElement>(null)

  const ThemeIcon = themeSetting === 'light' ? Sun : themeSetting === 'dark' ? Moon : Monitor

  return (
    <aside
      data-testid="sidebar"
      className={cn(
        'bg-sidebar text-sidebar-foreground fixed inset-y-0 left-0 z-40 flex w-72 shrink-0 flex-col border-r shadow-xl transition-transform duration-200',
        mobileOpen ? 'translate-x-0' : '-translate-x-full',
      )}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-4 pt-4 pb-2">
        <img src="/icon.svg" alt="" className="size-8 rounded-lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] leading-tight font-semibold">Typery</p>
          <p className="truncate text-xs text-muted-foreground">Markdown &amp; flowcharts</p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Theme"
              title={`Theme: ${themeSetting}`}
            >
              <ThemeIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Theme</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup
              value={themeSetting}
              onValueChange={(v) => onThemeChange(v as ThemeSetting)}
            >
              <DropdownMenuRadioItem value="light">
                <Sun /> Light
                {themeSetting === 'light' && <Check className="ml-auto size-4" />}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark">
                <Moon /> Dark
                {themeSetting === 'dark' && <Check className="ml-auto size-4" />}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="system">
                <Monitor /> System
                {themeSetting === 'system' && <Check className="ml-auto size-4" />}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
        >
          <X />
        </Button>
      </div>

      {/* Search */}
      <div className="px-3 pt-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchRef}
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search notes…"
            aria-label="Search notes"
            className="pl-8"
          />
        </div>
      </div>

      {/* Create + import/export */}
      <div className="space-y-2 px-3 pt-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="w-full" data-testid="new-note-button">
              <Plus /> New note <ChevronDown className="opacity-60" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            <DropdownMenuItem onSelect={() => onCreate('markdown')}>
              <FileText /> Markdown note
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onCreate('drawing')}>
              <PenTool /> Drawing board
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="flex gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="flex-1">
                <Upload /> Import <ChevronDown className="opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuItem onSelect={() => backupInputRef.current?.click()}>
                <FileJson /> Backup JSON…
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => markdownInputRef.current?.click()}>
                <FileUp /> Markdown files…
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => onPasteFromClipboard()}>
                <ClipboardPaste /> Paste from clipboard
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="flex-1">
                <Download /> Export <ChevronDown className="opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onSelect={onExportBackup}>
                <FileJson /> Full backup (.json)
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onExportZip}>
                <FileArchive /> All notes (.zip)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <input
          ref={backupInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-label="Import backup JSON"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) onImportBackup(file)
            e.target.value = ''
          }}
        />
        <input
          ref={markdownInputRef}
          type="file"
          accept=".md,.markdown,.txt,text/markdown"
          multiple
          className="hidden"
          aria-label="Import markdown files"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) onImportMarkdown(e.target.files)
            e.target.value = ''
          }}
        />
      </div>

      {/* Tag filter */}
      {tags.length > 0 && (
        <fieldset className="flex min-w-0 flex-wrap gap-1.5 px-3 pt-3" aria-label="Filter by tag">
          <button
            type="button"
            data-testid="tag-chip"
            aria-pressed={activeTag === null}
            onClick={() => onTagChange(null)}
            className={cn(
              'rounded-full border px-2 py-0.5 text-xs transition-colors',
              activeTag === null
                ? 'border-transparent bg-primary text-primary-foreground'
                : 'hover:bg-accent',
            )}
          >
            All · {totalCount}
          </button>
          {tags.map(({ tag, count }) => (
            <button
              key={tag}
              type="button"
              data-testid="tag-chip"
              aria-pressed={activeTag === tag}
              onClick={() => onTagChange(activeTag === tag ? null : tag)}
              className={cn(
                'rounded-full border px-2 py-0.5 text-xs transition-colors',
                activeTag === tag
                  ? 'border-transparent bg-primary text-primary-foreground'
                  : 'hover:bg-accent',
              )}
            >
              #{tag} · {count}
            </button>
          ))}
        </fieldset>
      )}

      {/* Note list */}
      <ScrollArea className="mt-3 min-h-0 flex-1">
        <div className="space-y-0.5 px-2 pb-3">
          {notes.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              {totalCount === 0 ? 'No notes yet.' : 'No notes match your search.'}
            </p>
          ) : (
            notes.map((note) => {
              const isSelected = note.id === selectedId
              const text =
                note.kind === 'drawing'
                  ? `Drawing · ${note.drawing?.elements.length ?? 0} elements`
                  : snippet(note.content)
              return (
                <button
                  key={note.id}
                  type="button"
                  data-testid="note-item"
                  data-note-id={note.id}
                  aria-current={isSelected || undefined}
                  onClick={() => onSelect(note.id)}
                  className={cn(
                    'w-full rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-accent',
                    isSelected && 'bg-accent',
                  )}
                >
                  <span className="flex items-center gap-1.5">
                    {note.pinned ? (
                      <Pin className="size-3.5 shrink-0 text-muted-foreground" />
                    ) : note.kind === 'drawing' ? (
                      <PenTool className="size-3.5 shrink-0 text-muted-foreground" />
                    ) : null}
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {note.title || 'Untitled'}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {formatRelative(note.updatedAt)}
                    </span>
                  </span>
                  {text && (
                    <span className="mt-0.5 block line-clamp-2 text-xs text-muted-foreground">
                      {text}
                    </span>
                  )}
                  {note.tags.length > 0 && (
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      {note.tags.slice(0, 3).map((tag) => (
                        <Badge
                          key={tag}
                          variant="secondary"
                          className="px-1.5 py-0 text-[10px]"
                        >
                          #{tag}
                        </Badge>
                      ))}
                      {note.tags.length > 3 && (
                        <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                          +{note.tags.length - 3}
                        </Badge>
                      )}
                    </span>
                  )}
                </button>
              )
            })
          )}
        </div>
      </ScrollArea>

      {/* Footer */}
      <div className="flex items-center justify-between border-t px-4 py-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5" title="Bytes stored in this browser">
          <HardDrive className="size-3.5" />
          {formatBytes(storageBytes)} local
        </span>
        <span>
          {totalCount} {totalCount === 1 ? 'note' : 'notes'}
        </span>
      </div>
    </aside>
  )
}
