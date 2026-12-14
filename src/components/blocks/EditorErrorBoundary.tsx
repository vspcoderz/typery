import { Component, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'

interface Props {
  children: ReactNode
  onReset: () => void
}

interface State {
  error: Error | null
}

/** A corrupt/incompatible stored document must never blank the whole app. */
export class EditorErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error('Page editor failed:', error)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
          <p className="font-medium">This page’s blocks couldn’t be opened.</p>
          <p className="mt-1 text-muted-foreground">
            The stored document may be from an incompatible version. Resetting clears the
            blocks (title and properties are kept) — export a backup first if you need the raw data.
          </p>
          <p className="mt-2 font-mono text-xs text-muted-foreground">{this.state.error.message}</p>
          <Button
            size="sm"
            variant="outline"
            className="mt-3"
            onClick={() => {
              this.props.onReset()
              this.setState({ error: null })
            }}
          >
            Reset blocks
          </Button>
        </div>
      )
    }
    return this.props.children
  }
}
