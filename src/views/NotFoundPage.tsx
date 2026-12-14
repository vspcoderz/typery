import { Button } from '@/components/ui/button'

interface NotFoundPageProps {
  title?: string
  description?: string
  primaryLabel?: string
  onPrimary: () => void
}

export function NotFoundPage({
  title = 'This page does not exist',
  description = 'The link may be broken, or the page may have been moved to Trash.',
  primaryLabel = 'Go to Dashboard',
  onPrimary,
}: NotFoundPageProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-7xl font-bold tracking-tight text-muted-foreground/35 tabular-nums" aria-hidden>
        404
      </p>
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
      <div className="mt-1 flex gap-2">
        <Button onClick={onPrimary}>{primaryLabel}</Button>
        <Button variant="outline" onClick={() => window.history.back()}>
          Go back
        </Button>
      </div>
    </div>
  )
}
