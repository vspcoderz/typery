import { useState } from 'react'
import {
  ChevronRight,
  ClipboardPaste,
  Database,
  Download,
  FileArchive,
  FileJson,
  FileUp,
  Home,
  Info,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  Timer,
} from '@/lib/icons'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import type { WorkspaceApi } from '@/hooks/useWorkspace'
import { storageUsageBytes } from '@/lib/storage'
import type { ThemeSetting } from '@/lib/types'
import { formatBytes } from '@/lib/utils'
import { cn } from '@/lib/utils'

type Pane = 'general' | 'appearance' | 'focus' | 'data' | 'about'

interface NavItem {
  id: Pane
  label: string
  icon: typeof Home
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Workspace',
    items: [
      { id: 'general', label: 'General', icon: Home },
      { id: 'appearance', label: 'Appearance', icon: Moon },
      { id: 'focus', label: 'Focus timer', icon: Timer },
    ],
  },
  {
    label: 'Data',
    items: [{ id: 'data', label: 'Backup & restore', icon: Database }],
  },
  {
    label: 'App',
    items: [{ id: 'about', label: 'About', icon: Info }],
  },
]

interface SettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  themeSetting: ThemeSetting
  onThemeChange: (t: ThemeSetting) => void
  workspace: WorkspaceApi
  onExportBackup: () => void
  onExportZip: () => void
  onPasteFromClipboard: () => void
}

const selectCls =
  'h-9 rounded-md border bg-transparent px-2 text-sm text-foreground outline-none focus-visible:border-ring'

const THEME_CARDS: { value: ThemeSetting; label: string; desc: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', desc: 'Always light', icon: Sun },
  { value: 'dark', label: 'Dark', desc: 'Always dark', icon: Moon },
  { value: 'system', label: 'System', desc: 'Match your OS', icon: Monitor },
]

function Row({
  label,
  desc,
  children,
}: {
  label: string
  desc?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">{label}</p>
        {desc && <p className="mt-0.5 text-xs text-muted-foreground">{desc}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border/60 bg-card p-4 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_8px_24px_-12px_rgb(0_0_0/0.15)]">{children}</div>
  )
}

export function SettingsDialog({
  open,
  onOpenChange,
  themeSetting,
  onThemeChange,
  workspace,
  onExportBackup,
  onExportZip,
  onPasteFromClipboard,
}: SettingsDialogProps) {
  const [pane, setPane] = useState<Pane>('general')
  const [armReset, setArmReset] = useState(false)
  const { settings, setSettings } = workspace

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setPane('general')
      setArmReset(false)
    }
    onOpenChange(next)
  }

  const close = () => handleOpenChange(false)
  const clickInput = (id: string) => {
    close()
    requestAnimationFrame(() => document.getElementById(id)?.click())
  }

  const resetWorkspace = () => {
    if (!armReset) {
      setArmReset(true)
      return
    }
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('typery.')) localStorage.removeItem(key)
    }
    window.location.hash = '#/dashboard'
    window.location.reload()
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="overflow-hidden p-0 sm:max-w-4xl">
        <DialogTitle className="sr-only">Settings</DialogTitle>
        <DialogDescription className="sr-only">
          Typery settings: workspace, appearance, focus timer, backup and about.
        </DialogDescription>

        <div className="flex max-h-[90vh] flex-col sm:h-[720px] sm:flex-row">
          {/* Left nav */}
          <nav
            aria-label="Settings sections"
            className="flex shrink-0 flex-col border-b border-border/60 bg-muted/30 sm:w-60 sm:border-b-0 sm:border-r"
          >
            <div className="px-6 pt-6 pb-3">
              <p className="text-xl font-bold tracking-tight text-foreground">Settings</p>
            </div>
            <div className="flex gap-4 overflow-x-auto px-3 pb-3 sm:flex-col sm:overflow-y-auto sm:px-3 sm:pb-5">
              {NAV_GROUPS.map((group) => (
                <div key={group.label} className="shrink-0 sm:shrink">
                  <p className="hidden px-2 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase sm:block">
                    {group.label}
                  </p>
                  <div className="flex gap-1 sm:flex-col">
                    {group.items.map((item) => {
                      const active = pane === item.id
                      const Icon = item.icon
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setPane(item.id)}
                          className={cn(
                            'flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm whitespace-nowrap',
                            active
                              ? 'bg-[linear-gradient(to_bottom,color-mix(in_oklch,var(--primary)_88%,white),var(--primary))] font-medium text-primary-foreground shadow-sm'
                              : 'text-foreground/80 hover:bg-accent',
                          )}
                        >
                          <Icon className="size-4 shrink-0" />
                          <span className="flex-1 text-left">{item.label}</span>
                          {active && <ChevronRight className="size-3.5 shrink-0" />}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-auto hidden items-center gap-2 border-t border-border/60 px-5 py-4 sm:flex">
              <ShieldCheck className="size-4 shrink-0 text-muted-foreground" />
              <p className="text-xs leading-snug text-muted-foreground">
                All data is stored locally in this browser.
              </p>
            </div>
          </nav>

          {/* Right pane */}
          <div className="min-w-0 flex-1 overflow-y-auto bg-muted/40 p-6 sm:p-9">
            {pane === 'general' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">General</h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">Workspace basics and local storage.</p>
                </div>
                <div className="divide-y divide-border/60">
                  <Row label="Workspace name" desc="Shown at the top of the sidebar.">
                    <InputLike
                      value={settings.workspaceName}
                      ariaLabel="Workspace name"
                      onChange={(v) => setSettings({ ...settings, workspaceName: v })}
                    />
                  </Row>
                  <Row label="Pages" desc="Includes database rows and drawings.">
                    <span className="text-sm font-medium text-foreground">{workspace.pages.length}</span>
                  </Row>
                  <Row label="Databases" desc="Table, board, calendar and gallery views.">
                    <span className="text-sm font-medium text-foreground">{workspace.databases.length}</span>
                  </Row>
                  <Row label="Stored locally" desc="Everything lives in this browser.">
                    <span className="text-sm font-medium text-foreground">{formatBytes(storageUsageBytes())}</span>
                  </Row>
                </div>
              </div>
            )}

            {pane === 'appearance' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">Appearance</h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">Theme for the whole workspace, editor included.</p>
                </div>
                <fieldset className="m-0 grid grid-cols-3 gap-3 border-0 p-0">
                  <legend className="sr-only">Theme</legend>
                  {THEME_CARDS.map(({ value, label, desc, icon: Icon }) => {
                    const selected = themeSetting === value
                    return (
                      // biome-ignore lint/a11y/useSemanticElements: button-styled radio theme cards
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => onThemeChange(value)}
                        className={cn(
                          'rounded-xl p-5 text-left shadow-sm transition-all',
                          selected
                            ? 'bg-accent ring-2 ring-primary'
                            : 'border border-border/60 bg-card hover:bg-accent/60',
                        )}
                      >
                        <Icon className="size-6" />
                        <span className="mt-2 block text-sm font-medium text-foreground">{label}</span>
                        <span className="block text-xs text-muted-foreground">{desc}</span>
                      </button>
                    )
                  })}
                </fieldset>
              </div>
            )}

            {pane === 'focus' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">Focus timer</h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">Used by the Pomodoro widgets on your dashboard.</p>
                </div>
                <div className="divide-y divide-border/60">
                  <Row label="Focus duration" desc="One deep-work block.">
                    <select
                      aria-label="Focus duration"
                      className={selectCls}
                      value={settings.pomodoroMinutes}
                      onChange={(e) => setSettings({ ...settings, pomodoroMinutes: Number(e.target.value) })}
                    >
                      {[15, 25, 50, 90].map((m) => (
                        <option key={m} value={m}>{m} minutes</option>
                      ))}
                    </select>
                  </Row>
                  <Row label="Break duration" desc="Rest between focus blocks.">
                    <select
                      aria-label="Break duration"
                      className={selectCls}
                      value={settings.breakMinutes}
                      onChange={(e) => setSettings({ ...settings, breakMinutes: Number(e.target.value) })}
                    >
                      {[5, 10, 15].map((m) => (
                        <option key={m} value={m}>{m} minutes</option>
                      ))}
                    </select>
                  </Row>
                </div>
              </div>
            )}

            {pane === 'data' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">Backup &amp; restore</h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    Export a backup before clearing browser data. Old v1 backups import and migrate automatically.
                  </p>
                </div>
                <div className="space-y-2">
                    <Button variant="outline" className="w-full justify-start" onClick={() => clickInput('typery-backup-input')}>
                      <FileJson /> Import backup JSON…
                    </Button>
                    <Button variant="outline" className="w-full justify-start" onClick={() => clickInput('typery-markdown-input')}>
                      <FileUp /> Import markdown files…
                    </Button>
                    <Button variant="outline" className="w-full justify-start" onClick={() => { close(); onPasteFromClipboard() }}>
                      <ClipboardPaste /> Paste markdown from clipboard
                    </Button>
                    <Separator />
                    <Button variant="outline" className="w-full justify-start" onClick={() => { close(); onExportBackup() }}>
                      <Download /> Export full backup (.json)
                    </Button>
                    <Button variant="outline" className="w-full justify-start" onClick={() => { close(); onExportZip() }}>
                      <FileArchive /> Export all pages (.zip)
                    </Button>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Stored locally: {formatBytes(storageUsageBytes())}
                  </p>
                </div>
              </div>
            )}

            {pane === 'about' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">About</h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">Typery — a local-first workspace.</p>
                </div>
                <Card>
                  <p className="text-sm leading-relaxed text-foreground/90">
                    Pages, databases, tasks, habits and focus — everything lives in your
                    browser&apos;s localStorage. No account, no server. Export a backup
                    anytime to move or archive your workspace.
                  </p>
                  <Separator className="my-4" />
                  <div className="space-y-2 text-sm">
                    <p className="flex items-center justify-between gap-3">
                      <span className="text-muted-foreground">Open search / command palette</span>
                      <kbd className="rounded border px-1.5 py-0.5 font-mono text-[11px]">Ctrl K</kbd>
                    </p>
                    <p className="flex items-center justify-between gap-3">
                      <span className="text-muted-foreground">New page</span>
                      <kbd className="rounded border px-1.5 py-0.5 font-mono text-[11px]">Alt N</kbd>
                    </p>
                    <p className="flex items-center justify-between gap-3">
                      <span className="text-muted-foreground">Block menu in the editor</span>
                      <kbd className="rounded border px-1.5 py-0.5 font-mono text-[11px]">/</kbd>
                    </p>
                    <p className="flex items-center justify-between gap-3">
                      <span className="text-muted-foreground">Resize sidebar</span>
                      <span className="text-foreground">Drag its right edge</span>
                    </p>
                  </div>
                  <Separator className="my-4" />
                  <p className="text-xs text-muted-foreground">
                    UI/UX by{' '}
                    <a href="https://vspcoderz.tech" target="_blank" rel="noreferrer" className="font-medium text-foreground underline hover:text-primary">
                      lavenv0
                    </a>
                  </p>
                </Card>

                <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4">
                  <p className="text-sm font-semibold text-foreground">Reset workspace</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Deletes every page, database, task, habit and setting stored in this
                    browser, then reloads with a fresh workspace. Export a backup first.
                  </p>
                  <Button
                    variant="destructive"
                    size="sm"
                    className="mt-3"
                    aria-label="Reset workspace"
                    onClick={resetWorkspace}
                  >
                    {armReset ? 'Click again to confirm reset' : 'Reset workspace…'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function InputLike({
  value,
  onChange,
  ariaLabel,
}: {
  value: string
  onChange: (v: string) => void
  ariaLabel: string
}) {
  return (
    <input
      value={value}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Typery"
      maxLength={40}
      className="h-9 w-44 rounded-md border bg-transparent px-2.5 text-sm text-foreground outline-none focus-visible:border-ring"
    />
  )
}
