import { useCallback, useMemo, useRef } from 'react'
import { MantineProvider } from '@mantine/core'
import '@mantine/core/styles.css'
import '@blocknote/mantine/style.css'
import { BlockNoteView } from '@blocknote/mantine'
import {
  getDefaultReactSlashMenuItems,
  SuggestionMenuController,
  useCreateBlockNote,
  type DefaultReactSuggestionItem,
} from '@blocknote/react'
import { Database, PenTool, Workflow } from '@/lib/icons'
import { filterSuggestionItems } from '@blocknote/core/extensions'
import { typerySchema } from './customBlocks'
import type { Database as WorkspaceDatabase } from '@/lib/workspaceTypes'

interface PageEditorProps {
  pageId: string
  initialBlocks: unknown[]
  dark: boolean
  databases: WorkspaceDatabase[]
  onChange: (blocks: unknown[]) => void
  onCreateDatabase: () => WorkspaceDatabase
  onOpenDrawingPage: () => void
}

export function PageEditor({
  pageId,
  initialBlocks,
  dark,
  databases,
  onChange,
  onCreateDatabase,
  onOpenDrawingPage,
}: PageEditorProps) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const databasesRef = useRef(databases)
  databasesRef.current = databases
  const callbacksRef = useRef({ onCreateDatabase, onOpenDrawingPage })
  callbacksRef.current = { onCreateDatabase, onOpenDrawingPage }

  // biome-ignore lint/correctness/useExhaustiveDependencies: editor remounts per page via key + pageId dep
  const initialContent = useMemo(() => {
    const blocks = (initialBlocks ?? []).filter(
      (b): b is Record<string, unknown> =>
        typeof b === 'object' && b !== null && typeof (b as { type?: unknown }).type === 'string',
    )
    // BlockNote needs at least one block and valid partial JSON.
    return (blocks.length > 0 ? blocks : [{ type: 'paragraph' }]) as never[]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId])

  const editor = useCreateBlockNote(
    {
      schema: typerySchema,
      initialContent,
    },
    [pageId],
  )

  const handleChange = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      onChange(editor.document as unknown[])
    }, 300)
  }, [editor, onChange])

  const getSlashItems = useCallback(
    async (query: string): Promise<DefaultReactSuggestionItem[]> => {
      const defaults = getDefaultReactSlashMenuItems(editor)
      const custom: DefaultReactSuggestionItem[] = [
        {
          title: 'Mermaid diagram',
          subtext: 'Flowchart rendered from code',
          aliases: ['diagram', 'flowchart', 'graph'],
          group: 'Typery',
          icon: <Workflow size={18} />,
          onItemClick: () => {
            const pos = editor.getTextCursorPosition()
            editor.insertBlocks(
              [{ type: 'mermaid', props: { code: 'flowchart TD\n  A[Start] --> B[Done]' } }],
              pos.block.id,
              'after',
            )
          },
        },
        {
          title: 'Drawing board',
          subtext: 'Create a drawing page',
          aliases: ['draw', 'sketch', 'canvas'],
          group: 'Typery',
          icon: <PenTool size={18} />,
          onItemClick: () => callbacksRef.current.onOpenDrawingPage(),
        },
        ...databasesRef.current.map((db) => ({
          title: `Database: ${db.title}`,
          subtext: 'Linked database view',
          aliases: ['table', 'board', 'database'],
          group: 'Typery',
          icon: <Database size={18} />,
          onItemClick: () => {
            const pos = editor.getTextCursorPosition()
            editor.insertBlocks(
              [{ type: 'databaseView' as const, props: { databaseId: db.id } }],
              pos.block.id,
              'after',
            )
          },
        })),
        {
          title: 'New database',
          subtext: 'Create a database and link it',
          aliases: ['table', 'board', 'calendar'],
          group: 'Typery',
          icon: <Database size={18} />,
          onItemClick: () => {
            const db = callbacksRef.current.onCreateDatabase()
            const pos = editor.getTextCursorPosition()
            editor.insertBlocks(
              [{ type: 'databaseView' as const, props: { databaseId: db.id } }],
              pos.block.id,
              'after',
            )
          },
        },
      ]
      return filterSuggestionItems([...defaults, ...custom], query)
    },
    [editor],
  )

  return (
    <MantineProvider forceColorScheme={dark ? 'dark' : 'light'}>
      <div data-testid="page-editor" className="min-h-40">
        <BlockNoteView editor={editor} theme={dark ? 'dark' : 'light'} onChange={handleChange}>
          <SuggestionMenuController
            triggerCharacter="/"
            getItems={getSlashItems}
          />
        </BlockNoteView>
      </div>
    </MantineProvider>
  )
}
