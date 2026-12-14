import {
  allBounds,
  boundsOf,
  cloneDrawing,
  drawingSearchText,
  hitTest,
  makeFreehand,
  makeLine,
  makeRect,
  makeTable,
  makeText,
  moveElement,
  normalizeBox,
  reorderLayer,
  resizeBoxElement,
  tableSize,
} from '@/lib/drawing'
import type { DrawingData } from '@/lib/types'

const style = { fill: 'none', stroke: '#000000', strokeWidth: 2 }

describe('factories', () => {
  it('makeTable creates a 3x3 grid', () => {
    const table = makeTable({ x: 10, y: 20 }, '#fff', '#000', 1)
    expect(table.rows).toHaveLength(3)
    expect(table.rows[0]).toHaveLength(3)
    expect(tableSize(table)).toEqual({ w: 360, h: 108 })
  })

  it('makeText defaults', () => {
    const text = makeText({ x: 1, y: 2 }, '#111')
    expect(text).toMatchObject({ type: 'text', text: 'Text', fontSize: 20, fill: '#111' })
  })
})

describe('normalizeBox', () => {
  it('handles drags in any direction', () => {
    expect(normalizeBox({ x: 10, y: 10 }, { x: 4, y: 30 })).toEqual({ x: 4, y: 10, w: 6, h: 20 })
    expect(normalizeBox({ x: 0, y: 0 }, { x: 5, y: 5 })).toEqual({ x: 0, y: 0, w: 5, h: 5 })
  })
})

describe('boundsOf', () => {
  it('rect uses its box', () => {
    const rect = { ...makeRect({ x: 5, y: 6 }, style), w: 100, h: 50 }
    expect(boundsOf(rect)).toEqual({ x: 5, y: 6, w: 100, h: 50 })
  })

  it('text approximates glyph extents', () => {
    const text = { ...makeText({ x: 20, y: 30 }, '#000'), text: 'abcd', fontSize: 10 }
    expect(boundsOf(text)).toEqual({ x: 20, y: 20, w: 24, h: 13 })
  })

  it('lines pad by stroke width', () => {
    const line = makeLine('line', [{ x: 10, y: 10 }, { x: 30, y: 26 }], style)
    expect(boundsOf(line)).toEqual({ x: 8, y: 8, w: 24, h: 20 })
  })
})

describe('allBounds', () => {
  it('unions element boxes and handles empty boards', () => {
    expect(allBounds([])).toBeNull()
    const a = { ...makeRect({ x: 0, y: 0 }, style), w: 10, h: 10 }
    const b = { ...makeRect({ x: 20, y: 5 }, style), w: 10, h: 30 }
    expect(allBounds([a, b])).toEqual({ x: 0, y: 0, w: 30, h: 35 })
  })
})

describe('hitTest', () => {
  const r1 = { ...makeRect({ x: 0, y: 0 }, style), w: 100, h: 100 }
  const r2 = { ...makeRect({ x: 50, y: 50 }, style), w: 100, h: 100 }

  it('returns the topmost element', () => {
    expect(hitTest([r1, r2], { x: 75, y: 75 })?.id).toBe(r2.id)
    expect(hitTest([r1, r2], { x: 10, y: 10 })?.id).toBe(r1.id)
  })

  it('returns undefined on a miss', () => {
    expect(hitTest([r1], { x: 500, y: 500 })).toBeUndefined()
  })

  it('ellipse equation rejects bounding-box corners', () => {
    const ellipse = { id: 'e', opacity: 1, type: 'ellipse' as const, x: 0, y: 0, w: 100, h: 100, fill: 'none', stroke: '#000', strokeWidth: 1 }
    expect(hitTest([ellipse], { x: 50, y: 50 })?.id).toBe('e')
    expect(hitTest([ellipse], { x: 2, y: 2 })).toBeUndefined()
  })

  it('diamond equation rejects corners', () => {
    const diamond = { id: 'd', opacity: 1, type: 'diamond' as const, x: 0, y: 0, w: 100, h: 100, fill: 'none', stroke: '#000', strokeWidth: 1 }
    expect(hitTest([diamond], { x: 50, y: 50 })?.id).toBe('d')
    expect(hitTest([diamond], { x: 2, y: 2 })).toBeUndefined()
  })
})

describe('moveElement', () => {
  it('shifts box elements immutably', () => {
    const rect = { ...makeRect({ x: 0, y: 0 }, style), w: 10, h: 10 }
    const moved = moveElement(rect, 5, -3)
    expect(moved).toMatchObject({ x: 5, y: -3 })
    expect(rect.x).toBe(0)
  })

  it('shifts every point of lines/freehand', () => {
    const line = makeLine('arrow', [{ x: 0, y: 0 }, { x: 10, y: 10 }], style)
    const moved = moveElement(line, 2, 3)
    expect(moved.type === 'arrow' && moved.points).toEqual([
      { x: 2, y: 3 },
      { x: 12, y: 13 },
    ])
    const free = makeFreehand([{ x: 0, y: 0 }, { x: 1, y: 1 }], style)
    expect(moveElement(free, 1, 1).type).toBe('freehand')
  })
})

describe('resizeBoxElement', () => {
  it('resizes rects', () => {
    const rect = { ...makeRect({ x: 0, y: 0 }, style), w: 10, h: 10 }
    const resized = resizeBoxElement(rect, { x: 5, y: 5, w: 40, h: 30 })
    expect(resized).toMatchObject({ x: 5, y: 5, w: 40, h: 30 })
  })

  it('derives table cell size from the new box', () => {
    const table = makeTable({ x: 0, y: 0 }, '#fff', '#000', 1)
    const resized = resizeBoxElement(table, { x: 0, y: 0, w: 300, h: 120 })
    if (resized.type === 'table') {
      expect(resized.colW).toBe(100)
      expect(resized.rowH).toBe(40)
    } else {
      throw new Error('expected table')
    }
  })
})

describe('drawingSearchText + cloneDrawing', () => {
  it('includes text and cell contents', () => {
    const drawing: DrawingData = {
      elements: [
        makeText({ x: 0, y: 0 }, '#000'),
        makeTable({ x: 0, y: 0 }, '#fff', '#000', 1),
      ],
    }
    drawing.elements[0] = { ...(drawing.elements[0] as ReturnType<typeof makeText>), text: 'findme' }
    const text = drawingSearchText(drawing)
    expect(text).toContain('findme')
    expect(text).toContain('Column 1')
    expect(drawingSearchText(undefined)).toBe('')
  })

  it('cloneDrawing is independent', () => {
    const drawing: DrawingData = {
      elements: [{ ...makeRect({ x: 1, y: 2 }, style), w: 5, h: 5 }],
    }
    const clone = cloneDrawing(drawing)
    const el = clone.elements[0]
    if (el.type === 'rect') el.x = 999
    const orig = drawing.elements[0]
    expect(orig.type === 'rect' && orig.x).toBe(1)
  })
})

describe('reorderLayer', () => {
  const els = () => ['a', 'b', 'c'].map((id) => ({ ...makeRect({ x: 0, y: 0 }, style), id }))
  const ids = (list: { id: string }[]) => list.map((el) => el.id)

  it('moves to front and back', () => {
    expect(ids(reorderLayer(els(), 'a', 'front'))).toEqual(['b', 'c', 'a'])
    expect(ids(reorderLayer(els(), 'c', 'back'))).toEqual(['c', 'a', 'b'])
  })

  it('swaps one step', () => {
    expect(ids(reorderLayer(els(), 'a', 'forward'))).toEqual(['b', 'a', 'c'])
    expect(ids(reorderLayer(els(), 'c', 'backward'))).toEqual(['a', 'c', 'b'])
  })

  it('no-ops at the edges and for unknown ids', () => {
    expect(ids(reorderLayer(els(), 'c', 'front'))).toEqual(['a', 'b', 'c'])
    expect(ids(reorderLayer(els(), 'a', 'backward'))).toEqual(['a', 'b', 'c'])
    expect(ids(reorderLayer(els(), 'missing', 'front'))).toEqual(['a', 'b', 'c'])
  })
})
