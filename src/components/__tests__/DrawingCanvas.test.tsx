import { fireEvent, render, screen } from '@testing-library/react'
import { DrawingCanvas } from '@/components/DrawingCanvas'
import { makeTable } from '@/lib/drawing'
import type { DrawElement } from '@/lib/types'

function setup(elements: DrawElement[] = []) {
  const onChange = vi.fn()
  const utils = render(
    <DrawingCanvas title="Board" elements={elements} onChange={onChange} dark={false} />,
  )
  const svg = screen.getByLabelText('Drawing canvas')
  return { onChange, svg, ...utils }
}

function drag(svg: HTMLElement, x1: number, y1: number, x2: number, y2: number) {
  fireEvent.pointerDown(svg, { clientX: x1, clientY: y1, pointerId: 1, button: 0 })
  fireEvent.pointerMove(svg, { clientX: x2, clientY: y2, pointerId: 1 })
  fireEvent.pointerUp(svg, { clientX: x2, clientY: y2, pointerId: 1 })
}

function lastElements(onChange: ReturnType<typeof vi.fn>): DrawElement[] {
  const calls = onChange.mock.calls
  return (calls[calls.length - 1]?.[0] ?? []) as DrawElement[]
}

describe('DrawingCanvas', () => {
  it('draws a rectangle by dragging', () => {
    const { onChange, svg } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Rectangle' }))
    drag(svg, 100, 100, 260, 190)
    const elements = lastElements(onChange)
    expect(elements).toHaveLength(1)
    expect(elements[0]).toMatchObject({ type: 'rect', x: 100, y: 100, w: 160, h: 90 })
  })

  it('places a table with the table tool', () => {
    const { onChange, svg } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Table' }))
    fireEvent.pointerDown(svg, { clientX: 50, clientY: 60, pointerId: 1, button: 0 })
    const elements = lastElements(onChange)
    expect(elements).toHaveLength(1)
    expect(elements[0].type).toBe('table')
    if (elements[0].type === 'table') {
      expect(elements[0].rows).toHaveLength(3)
    }
  })

  it('creates text and edits it in the inspector', () => {
    const { onChange, svg } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Text' }))
    fireEvent.pointerDown(svg, { clientX: 40, clientY: 80, pointerId: 1, button: 0 })
    const input = screen.getByLabelText('Text content')
    fireEvent.change(input, { target: { value: 'Hello board' } })
    const elements = lastElements(onChange)
    const text = elements.find((el) => el.type === 'text')
    expect(text?.type === 'text' && text.text).toBe('Hello board')
  })

  it('undoes the last committed change', () => {
    const { onChange, svg } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Rectangle' }))
    drag(svg, 10, 10, 110, 80)
    expect(lastElements(onChange)).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(lastElements(onChange)).toEqual([])
  })

  it('applies stroke style to the selected element', () => {
    const { onChange, svg } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Rectangle' }))
    drag(svg, 100, 100, 260, 190)
    // Element is auto-selected after drawing; dashed style via panel.
    fireEvent.click(screen.getByRole('button', { name: 'Dashed' }))
    const elements = lastElements(onChange)
    expect(elements[0].type).toBe('rect')
    if (elements[0].type === 'rect') {
      expect(elements[0].strokeStyle).toBe('dashed')
    }
    // Layers section is available for the selection.
    expect(screen.getByRole('button', { name: 'Bring to front' })).toBeInTheDocument()
  })

  it('renders seeded elements including table cells', () => {
    const table = makeTable({ x: 200, y: 10 }, '#ffffff', '#64748b', 1)
    const rect: DrawElement = {
      id: 'r1',
      opacity: 1,
      type: 'rect',
      x: 10,
      y: 10,
      w: 100,
      h: 60,
      fill: '#bfdbfe',
      stroke: '#2563eb',
      strokeWidth: 2,
    }
    setup([rect, table])
    expect(screen.getByText('Column 1')).toBeInTheDocument()
    expect(screen.getByText('Column 3')).toBeInTheDocument()
  })
})
