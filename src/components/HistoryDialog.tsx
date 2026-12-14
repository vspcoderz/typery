import { Camera, History, RotateCcw } from '@/lib/icons'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import type { NoteSnapshot } from '@/lib/types'
import { formatRelative, formatTimestamp, wordCount } from '@/lib/utils'

interface HistoryDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  noteTitle: string
  noteId: string | null
  snapshots: NoteSnapshot[]
  currentContent: string
  currentDrawingJson?: string
  onRestore: (snapshot: NoteSnapshot) => void
  onSnapshotNow: (noteId: string) => void
}

function snapshotSnippet(content: string): string {
  const lines = content
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  return lines.join(' ').replace(/\s+/g, ' ').slice(0, 160)
}

/** Version history for the selected note: restore any snapshot. */
export function HistoryDialog({
  open,
  onOpenChange,
  noteTitle,
  noteId,
  snapshots,
  currentContent,
  currentDrawingJson = '',
  onRestore,
  onSnapshotNow,
}: HistoryDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Version history</DialogTitle>
          <DialogDescription>
            Snapshots of “{noteTitle || 'Untitled'}” are saved automatically while you edit
            (up to 25 per note). Restoring replaces the current version.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            {snapshots.length} {snapshots.length === 1 ? 'snapshot' : 'snapshots'}
          </p>
          <Button
            variant="outline"
            size="sm"
            disabled={!noteId}
            onClick={() => noteId && onSnapshotNow(noteId)}
          >
            <Camera /> Save snapshot now
          </Button>
        </div>

        <ScrollArea className="min-h-0 flex-1">
          <div className="space-y-2 pr-3">
            {snapshots.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <History className="size-8 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  No snapshots yet — they appear automatically as you edit.
                </p>
              </div>
            ) : (
              snapshots.map((snap) => {
                const isCurrent =
                  snap.kind === 'drawing'
                    ? JSON.stringify(snap.drawing ?? { elements: [] }) ===
                      currentDrawingJson
                    : snap.content === currentContent
                const snapText =
                  snap.kind === 'drawing'
                    ? `Drawing · ${snap.drawing?.elements.length ?? 0} elements`
                    : snapshotSnippet(snap.content)
                return (
                  <div
                    key={snap.id}
                    data-testid="history-entry"
                    className="rounded-lg border p-3"
                  >
                    <div className="flex items-center gap-2">
                      <p className="min-w-0 flex-1 truncate text-sm font-medium">
                        {snap.title || 'Untitled'}
                      </p>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatRelative(snap.savedAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatTimestamp(snap.savedAt)} ·{' '}
                      {snap.kind === 'drawing'
                        ? `${snap.drawing?.elements.length ?? 0} elements`
                        : `${wordCount(snap.content)} words`}
                      {isCurrent && ' · current version'}
                    </p>
                    {snapText && (
                      <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">
                        {snapText}
                      </p>
                    )}
                    <div className="mt-2 flex justify-end">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isCurrent}
                        onClick={() => onRestore(snap)}
                      >
                        <RotateCcw /> Restore
                      </Button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
