import { useEffect, useId, useRef, useState } from 'react'
import { TriangleAlert } from '@/lib/icons'

let mermaidCounter = 0

interface MermaidBlockProps {
  chart: string
  dark: boolean
}

/** Renders a Mermaid code block to SVG, re-rendering on chart/theme change. */
export function MermaidBlock({ chart, dark }: MermaidBlockProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, '')
  const idRef = useRef(`typery-mermaid-${reactId}-${++mermaidCounter}`).current

  useEffect(() => {
    let cancelled = false
    const source = chart.trim()
    if (!source) {
      setError('Empty diagram.')
      return
    }
    // Mermaid (+ its ELK layout engine) is ~1.5MB — load it lazily so it
    // never blocks first paint or the initial bundle.
    void (async () => {
      try {
        const mermaid = (await import('mermaid')).default
        if (cancelled) return
        mermaid.initialize({
          startOnLoad: false,
          theme: dark ? 'dark' : 'default',
          securityLevel: 'strict',
          fontFamily: 'inherit',
        })
        const { svg } = await mermaid.render(idRef, source)
        if (cancelled || !containerRef.current) return
        containerRef.current.innerHTML = svg
        setError(null)
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Invalid diagram syntax.')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [chart, dark, idRef])

  if (error) {
    return (
      <div
        data-testid="mermaid-error"
        className="my-4 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm"
      >
        <p className="flex items-center gap-2 font-medium text-destructive">
          <TriangleAlert className="size-4 shrink-0" />
          Diagram error
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{error}</p>
        <pre className="mt-2 overflow-x-auto text-xs">{chart}</pre>
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      data-testid="mermaid-diagram"
      className="mermaid my-4 flex justify-center overflow-x-auto rounded-lg border bg-muted/30 px-3 py-4"
      role="img"
      aria-label="Flowchart diagram"
    />
  )
}
