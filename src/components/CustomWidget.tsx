import { useEffect, useRef, useState } from 'react'
import { ImagePlus } from '@/lib/icons'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { CustomWidget, CustomWidgetKind } from '@/lib/workspaceTypes'
import { toast } from 'sonner'

function normalizeUrl(raw: string): string {
  const v = raw.trim()
  if (!v) return ''
  return /^https?:\/\//i.test(v) ? v : `https://${v}`
}

function useIsDark(): boolean {
  const [dark, setDark] = useState(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false,
  )
  useEffect(() => {
    const el = document.documentElement
    const observer = new MutationObserver(() => setDark(el.classList.contains('dark')))
    observer.observe(el, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])
  return dark
}

function jsToSrcDoc(code: string, dark: boolean): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="light dark"><style>
body{font-family:Manrope,system-ui,sans-serif;margin:12px;color:${dark ? '#f5f5f5' : '#262626'};background:transparent}
pre{white-space:pre-wrap;font-family:inherit}
</style></head><body><script>
try {
${code}
} catch (e) {
  document.body.innerHTML = '<pre style="color:#dc2626">' + 'Error: ' + (e && e.message ? e.message : e) + '</pre>';
}
</script></body></html>`
}

interface CustomWidgetBodyProps {
  widget: CustomWidget
  /** Cap height when rendered inside the narrow dashboard panel. */
  maxHeight?: number
}

/**
 * Renders a user widget. HTML/JS run in a sandboxed iframe WITHOUT
 * allow-same-origin, so embed code cannot read this app's storage or DOM.
 */
export function CustomWidgetBody({ widget, maxHeight }: CustomWidgetBodyProps) {
  const dark = useIsDark()
  const height = maxHeight ? Math.min(widget.height, maxHeight) : widget.height
  // Keyed by URL, not a boolean: the dialog preview swaps content in place,
  // and a new URL deserves a fresh attempt.
  const [imgErrorUrl, setImgErrorUrl] = useState<string | null>(null)

  if (widget.kind === 'image') {
    if (!widget.content || imgErrorUrl === widget.content) {
      return (
        <div
          data-testid="custom-widget-body"
          data-kind="image"
          className="flex flex-col items-center justify-center gap-2 rounded-md bg-muted/50 px-4 text-center text-sm text-muted-foreground"
          style={{ height }}
        >
          <ImagePlus className="size-6 opacity-50" />
          <span>Image failed to load.</span>
          {widget.content.startsWith('http') && (
            <a className="text-primary hover:underline" href={widget.content} target="_blank" rel="noreferrer">
              Open original ↗
            </a>
          )}
        </div>
      )
    }
    return (
      <img
        data-testid="custom-widget-body"
        data-kind="image"
        src={widget.content}
        alt={widget.title}
        className="w-full rounded-md bg-muted object-cover"
        style={{ height }}
        loading="lazy"
        onError={() => setImgErrorUrl(widget.content)}
      />
    )
  }

  if (widget.kind === 'html') {
    return (
      <iframe
        data-testid="custom-widget-body"
        data-kind="html"
        title={widget.title}
        sandbox="allow-scripts"
        srcDoc={widget.content}
        loading="lazy"
        className="w-full rounded-md"
        style={{ height, border: 0 }}
      />
    )
  }

  if (widget.kind === 'js') {
    return (
      <iframe
        data-testid="custom-widget-body"
        data-kind="js"
        title={widget.title}
        sandbox="allow-scripts"
        srcDoc={jsToSrcDoc(widget.content, dark)}
        loading="lazy"
        className="w-full rounded-md"
        style={{ height, border: 0 }}
      />
    )
  }

  const url = normalizeUrl(widget.content)
  return (
    <div data-testid="custom-widget-body" data-kind="url">
      <iframe
        title={widget.title}
        sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
        src={url}
        loading="lazy"
        className="w-full rounded-md"
        style={{ height, border: 0 }}
      />
      <p className="mt-1.5 truncate text-xs text-muted-foreground">
        <a href={url} target="_blank" rel="noreferrer" className="hover:text-primary hover:underline">
          {url} ↗
        </a>{' '}
        (some sites block embedding)
      </p>
    </div>
  )
}

const KIND_HELP: Record<CustomWidgetKind, string> = {
  image: 'Paste an image URL or upload a file from this device. Large uploads may hit the local storage limit.',
  html: 'Raw HTML rendered in a sandboxed frame. Scripts run, but cannot access Typery or its storage.',
  js: 'JavaScript runs in a sandboxed frame. Use document.body to render your output.',
  url: 'Embed a web page by URL. Some sites refuse to be embedded.',
}

const KIND_LABEL: Record<CustomWidgetKind, string> = {
  image: 'Image widget',
  html: 'HTML embed widget',
  js: 'JavaScript embed widget',
  url: 'Web page widget',
}

interface CustomWidgetDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  kind: CustomWidgetKind
  initial: CustomWidget | null
  onSave: (values: { title: string; kind: CustomWidgetKind; content: string; height: number }) => void
}

export function CustomWidgetDialog({
  open,
  onOpenChange,
  kind,
  initial,
  onSave,
}: CustomWidgetDialogProps) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [content, setContent] = useState(initial?.content ?? '')
  const [height, setHeight] = useState(initial?.height ?? 260)
  const fileRef = useRef<HTMLInputElement>(null)
  const isEditing = initial != null
  const valid = title.trim() !== '' && content.trim() !== ''

  const onFile = (file: File | undefined) => {
    if (!file) return
    if (file.size > 1_500_000) {
      toast.warning('That image is large and may not fit in local storage. A URL or smaller file is safer.')
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') setContent(reader.result)
    }
    reader.readAsDataURL(file)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit widget' : `Add ${KIND_LABEL[kind].toLowerCase()}`}</DialogTitle>
          <DialogDescription>{KIND_HELP[kind]}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <label htmlFor="widget-title" className="mb-1 block text-sm font-medium">Title</label>
            <Input
              id="widget-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={kind === 'image' ? 'e.g. Vision board' : 'Widget title'}
              aria-label="Widget title"
            />
          </div>

          {kind === 'image' && (
            <div>
              <label htmlFor="widget-image-url" className="mb-1 block text-sm font-medium">Image URL</label>
              <div className="flex gap-2">
                <Input
                  id="widget-image-url"
                  value={content.startsWith('data:') ? '' : content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="https://…"
                  aria-label="Image URL"
                  className="flex-1"
                />
                <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
                  Upload…
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  aria-label="Upload image file"
                  onChange={(e) => {
                    onFile(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </div>
              {content.startsWith('data:') && (
                <p className="mt-1 text-xs text-muted-foreground">Using uploaded image from this device.</p>
              )}
            </div>
          )}

          {kind === 'html' && (
            <div>
              <label htmlFor="widget-html" className="mb-1 block text-sm font-medium">HTML code</label>
              <textarea
                id="widget-html"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={9}
                spellCheck={false}
                className="w-full rounded-md border bg-transparent p-2 font-mono text-xs outline-none focus:border-ring"
                aria-label="HTML code"
                placeholder="<div>…</div>"
              />
            </div>
          )}

          {kind === 'js' && (
            <div>
              <label htmlFor="widget-js" className="mb-1 block text-sm font-medium">JavaScript code</label>
              <textarea
                id="widget-js"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={9}
                spellCheck={false}
                className="w-full rounded-md border bg-transparent p-2 font-mono text-xs outline-none focus:border-ring"
                aria-label="JavaScript code"
                placeholder={"document.body.innerHTML = '<h2>Hello</h2>'"}
              />
            </div>
          )}

          {kind === 'url' && (
            <div>
              <label htmlFor="widget-url" className="mb-1 block text-sm font-medium">Web page URL</label>
              <Input
                id="widget-url"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="https://example.com"
                aria-label="Web page URL"
              />
            </div>
          )}

          {content.trim() !== '' && (
            <div>
              <p className="mb-1 text-sm font-medium">Preview</p>
              <CustomWidgetBody
                widget={{ id: 'preview', title: title.trim() || 'Preview', kind, content, height: Math.min(height, 260) }}
              />
            </div>
          )}

          <div className="flex items-center gap-2">
            <label htmlFor="widget-height" className="text-sm font-medium">Height</label>
            <select
              id="widget-height"
              aria-label="Widget height"
              className="h-9 rounded-md border bg-transparent px-2 text-sm outline-none focus-visible:border-ring"
              value={height}
              onChange={(e) => setHeight(Number(e.target.value))}
            >
              <option value={180}>Small</option>
              <option value={260}>Medium</option>
              <option value={360}>Large</option>
              <option value={480}>Extra large</option>
            </select>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!valid}
            onClick={() =>
              onSave({ title: title.trim(), kind, content: content.trim(), height })
            }
          >
            Save widget
          </Button>
        </DialogFooter>

      </DialogContent>
    </Dialog>
  )
}
