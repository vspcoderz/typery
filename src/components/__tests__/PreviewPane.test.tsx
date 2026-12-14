import { render, screen } from '@testing-library/react'
import mermaid from 'mermaid'
import { PreviewPane } from '@/components/PreviewPane'

vi.mock('mermaid', () => ({
  default: {
    initialize: vi.fn(),
    render: vi
      .fn()
      .mockResolvedValue({ svg: '<svg data-mock-diagram="1"></svg>', diagramType: 'flowchart' }),
  },
}))

const renderMock = vi.mocked(mermaid.render)

beforeEach(() => {
  renderMock.mockResolvedValue({
    svg: '<svg data-mock-diagram="1"></svg>',
    diagramType: 'flowchart',
  })
})

describe('PreviewPane', () => {
  it('renders markdown structure: heading, table, task list, code, math', () => {
    const content = [
      '# Heading',
      '',
      'Some **bold** text and $x^2$ math.',
      '',
      '| A | B |',
      '| --- | --- |',
      '| 1 | 2 |',
      '',
      '- [x] done thing',
      '',
      '```ts',
      'const answer = 42',
      '```',
    ].join('\n')
    const { container } = render(<PreviewPane content={content} dark={false} />)
    expect(screen.getByRole('heading', { name: 'Heading' })).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByRole('checkbox')).toBeChecked()
    expect(container.querySelector('code.language-ts')).not.toBeNull()
    expect(container.querySelector('.katex')).not.toBeNull()
  })

  it('renders a mermaid block as a diagram', async () => {
    render(
      <PreviewPane
        content={'```mermaid\nflowchart TD\n  A --> B\n```'}
        dark={false}
      />,
    )
    const diagram = await screen.findByTestId('mermaid-diagram')
    expect(diagram.innerHTML).toContain('data-mock-diagram')
  })

  it('shows an error box for invalid mermaid', async () => {
    renderMock.mockRejectedValueOnce(new Error('Parse error on line 1'))
    render(
      <PreviewPane
        content={'```mermaid\nflowchart TD\n  A -->\n```'}
        dark={false}
      />,
    )
    const box = await screen.findByTestId('mermaid-error')
    expect(box).toHaveTextContent('Parse error on line 1')
  })

  it('shows a placeholder for empty content', () => {
    render(<PreviewPane content="   " dark={false} />)
    expect(screen.getByText(/Nothing to preview yet/)).toBeInTheDocument()
  })
})
