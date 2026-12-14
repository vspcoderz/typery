import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Sidebar, type SidebarProps } from '@/components/Sidebar'
import { makeNote } from '@/test/factories'

function makeProps(overrides: Partial<SidebarProps> = {}): SidebarProps {
  const notes = [
    makeNote({
      id: '1',
      title: 'Alpha note',
      content: 'hello **world** stuff',
      tags: ['mermaid'],
      pinned: true,
    }),
    makeNote({
      id: '2',
      title: 'Beta board',
      kind: 'drawing',
      content: '',
      drawing: { elements: [] },
      tags: [],
    }),
  ]
  return {
    notes,
    totalCount: notes.length,
    selectedId: '1',
    onSelect: vi.fn(),
    onCreate: vi.fn(),
    query: '',
    onQueryChange: vi.fn(),
    activeTag: null,
    onTagChange: vi.fn(),
    tags: [{ tag: 'mermaid', count: 1 }],
    themeSetting: 'system',
    onThemeChange: vi.fn(),
    onImportBackup: vi.fn(),
    onImportMarkdown: vi.fn(),
    onExportBackup: vi.fn(),
    onExportZip: vi.fn(),
    onPasteFromClipboard: vi.fn(),
    storageBytes: 2048,
    mobileOpen: true,
    onCloseMobile: vi.fn(),
    ...overrides,
  }
}

describe('Sidebar', () => {
  it('renders notes with snippets and drawing rows', () => {
    render(<Sidebar {...makeProps()} />)
    expect(screen.getByText('Alpha note')).toBeInTheDocument()
    expect(screen.getByText(/hello world stuff/)).toBeInTheDocument()
    expect(screen.getByText(/Drawing · 0 elements/)).toBeInTheDocument()
    expect(screen.getByText('2.0 KB local')).toBeInTheDocument()
  })

  it('selects a note on click', async () => {
    const user = userEvent.setup()
    const props = makeProps()
    render(<Sidebar {...props} />)
    await user.click(screen.getByText('Beta board'))
    expect(props.onSelect).toHaveBeenCalledWith('2')
  })

  it('reports search input changes', () => {
    const props = makeProps()
    render(<Sidebar {...props} />)
    fireEvent.change(screen.getByLabelText('Search notes'), {
      target: { value: 'alpha' },
    })
    expect(props.onQueryChange).toHaveBeenCalledWith('alpha')
  })

  it('filters by tag chip', async () => {
    const user = userEvent.setup()
    const props = makeProps()
    render(<Sidebar {...props} />)
    await user.click(screen.getByRole('button', { name: '#mermaid · 1' }))
    expect(props.onTagChange).toHaveBeenCalledWith('mermaid')
    await user.click(screen.getByRole('button', { name: 'All · 2' }))
    expect(props.onTagChange).toHaveBeenCalledWith(null)
  })

  it('creates notes via the New menu', async () => {
    const user = userEvent.setup()
    const props = makeProps()
    render(<Sidebar {...props} />)
    await user.click(screen.getByTestId('new-note-button'))
    await user.click(screen.getByRole('menuitem', { name: /Drawing board/ }))
    expect(props.onCreate).toHaveBeenCalledWith('drawing')

    await user.click(screen.getByTestId('new-note-button'))
    await user.click(screen.getByRole('menuitem', { name: /Markdown note/ }))
    expect(props.onCreate).toHaveBeenCalledWith('markdown')
  })

  it('wires import/export menu actions', async () => {
    const user = userEvent.setup()
    const props = makeProps()
    render(<Sidebar {...props} />)

    await user.click(screen.getByRole('button', { name: /Import/ }))
    await user.click(screen.getByRole('menuitem', { name: /Paste from clipboard/ }))
    expect(props.onPasteFromClipboard).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: /Export/ }))
    await user.click(screen.getByRole('menuitem', { name: /Full backup/ }))
    expect(props.onExportBackup).toHaveBeenCalledTimes(1)
  })

  it('switches theme from the header menu', async () => {
    const user = userEvent.setup()
    const props = makeProps()
    render(<Sidebar {...props} />)
    await user.click(screen.getByRole('button', { name: 'Theme' }))
    const darkItem = await screen.findByRole('menuitemradio', { name: /Dark/ })
    await user.click(darkItem)
    expect(props.onThemeChange).toHaveBeenCalledWith('dark')
  })
})
