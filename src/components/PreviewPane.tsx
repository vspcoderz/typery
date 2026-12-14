import { memo, type ReactElement } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import 'katex/dist/katex.min.css'
import { MermaidBlock } from '@/components/MermaidBlock'
import { extractText } from '@/lib/utils'

interface PreviewPaneProps {
  content: string
  dark: boolean
}

/**
 * Live markdown preview: GFM + math (KaTeX) + syntax highlighting,
 * with ```mermaid blocks rendered as real diagrams.
 */
export const PreviewPane = memo(function PreviewPane({ content, dark }: PreviewPaneProps) {
  const components: Components = {
    pre({ children }) {
      // Unwrap the <pre> when the child is a mermaid block — MermaidBlock
      // renders its own container, so a <pre> wrapper would be invalid.
      const child = (Array.isArray(children) ? children[0] : children) as
        | ReactElement<{ className?: string }>
        | undefined
      if (child?.props?.className?.includes('language-mermaid')) {
        return <>{children}</>
      }
      return <pre>{children}</pre>
    },
    code({ className, children, node: _node, ...props }) {
      if (className?.includes('language-mermaid')) {
        return <MermaidBlock chart={extractText(children)} dark={dark} />
      }
      return (
        <code className={className} {...props}>
          {children}
        </code>
      )
    },
    a({ href, children, ...props }) {
      return (
        <a href={href} target="_blank" rel="noreferrer noopener" {...props}>
          {children}
        </a>
      )
    },
  }

  return (
    <div className="h-full overflow-y-auto" data-testid="preview-pane">
      <article className="prose prose-neutral prose-sm dark:prose-invert sm:prose-base mx-auto max-w-none px-5 py-4 lg:px-8">
        {content.trim() ? (
          <ReactMarkdown
            remarkPlugins={[remarkGfm, remarkMath]}
            rehypePlugins={[rehypeHighlight, rehypeKatex]}
            components={components}
          >
            {content}
          </ReactMarkdown>
        ) : (
          <p className="text-muted-foreground italic">
            Nothing to preview yet — start writing markdown on the left.
          </p>
        )}
      </article>
    </div>
  )
})
