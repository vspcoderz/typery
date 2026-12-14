import { useMemo } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import { oneDark } from '@codemirror/theme-one-dark'
import { EditorView } from '@codemirror/view'

interface EditorPaneProps {
  value: string
  onChange: (value: string) => void
  dark: boolean
}

/** CodeMirror 6 markdown editor with embedded-language highlighting. */
export function EditorPane({ value, onChange, dark }: EditorPaneProps) {
  const extensions = useMemo(
    () => [
      markdown({ base: markdownLanguage, codeLanguages: languages }),
      EditorView.lineWrapping,
    ],
    [],
  )

  return (
    <div className="h-full" data-testid="editor-pane">
      <CodeMirror
        value={value}
        height="100%"
        extensions={extensions}
        theme={dark ? oneDark : 'light'}
        placeholder={
          'Start writing in markdown…\n\nTip: wrap a diagram in ```mermaid to draw a flowchart.'
        }
        basicSetup={{
          lineNumbers: false,
          foldGutter: false,
          highlightActiveLine: true,
          highlightActiveLineGutter: false,
        }}
        onChange={onChange}
        className="h-full text-sm"
        aria-label="Markdown editor"
      />
    </div>
  )
}
