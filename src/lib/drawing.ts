import type {
  BoxElement,
  DiamondElement,
  DrawElement,
  DrawingData,
  EllipseElement,
  FreehandElement,
  LineElement,
  Pt,
  RectElement,
  Sloppiness,
  StrokeStyle,
  TableElement,
  TextElement,
} from './types'
import { uid } from './utils'

export interface ElementStyle {
  fill: string
  stroke: string
  strokeWidth: number
  strokeStyle?: StrokeStyle
  sloppiness?: Sloppiness
}

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

// ---------------------------------------------------------------------------
// Factories
// ---------------------------------------------------------------------------

function base(): { id: string; opacity: number } {
  return { id: uid(), opacity: 1 }
}

export function makeRect(at: Pt, style: ElementStyle): RectElement {
  return { ...base(), type: 'rect', x: at.x, y: at.y, w: 0, h: 0, ...style }
}

export function makeEllipse(at: Pt, style: ElementStyle): EllipseElement {
  return { ...base(), type: 'ellipse', x: at.x, y: at.y, w: 0, h: 0, ...style }
}

export function makeDiamond(at: Pt, style: ElementStyle): DiamondElement {
  return { ...base(), type: 'diamond', x: at.x, y: at.y, w: 0, h: 0, ...style }
}

export function makeLine(
  type: 'line' | 'arrow',
  points: Pt[],
  style: ElementStyle,
): LineElement {
  return {
    ...base(),
    type,
    points,
    stroke: style.stroke,
    strokeWidth: style.strokeWidth,
    strokeStyle: style.strokeStyle,
    sloppiness: style.sloppiness,
  }
}

export function makeFreehand(points: Pt[], style: ElementStyle): FreehandElement {
  return {
    ...base(),
    type: 'freehand',
    points,
    stroke: style.stroke,
    strokeWidth: style.strokeWidth,
    strokeStyle: style.strokeStyle,
    sloppiness: style.sloppiness,
  }
}

export function makeText(at: Pt, fill: string): TextElement {
  return { ...base(), type: 'text', x: at.x, y: at.y, text: 'Text', fontSize: 20, fill }
}

export function makeTable(
  at: Pt,
  fill: string,
  stroke: string,
  strokeWidth: number,
  strokeStyle: StrokeStyle = 'solid',
  sloppiness: Sloppiness = 'architect',
): TableElement {
  return {
    ...base(),
    type: 'table',
    x: at.x,
    y: at.y,
    rows: [
      ['Column 1', 'Column 2', 'Column 3'],
      ['', '', ''],
      ['', '', ''],
    ],
    colW: 120,
    rowH: 36,
    fill,
    stroke,
    strokeWidth,
    strokeStyle,
    sloppiness,
  }
}

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

/** Positive-dimension box between two drag corners. */
export function normalizeBox(a: Pt, b: Pt): Box {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(b.x - a.x),
    h: Math.abs(b.y - a.y),
  }
}

export function tableSize(el: TableElement): { w: number; h: number } {
  const cols = el.rows[0]?.length ?? 0
  return { w: cols * el.colW, h: el.rows.length * el.rowH }
}

export function boundsOf(el: DrawElement): Box {
  switch (el.type) {
    case 'rect':
    case 'ellipse':
    case 'diamond':
      return { x: el.x, y: el.y, w: el.w, h: el.h }
    case 'table': {
      const { w, h } = tableSize(el)
      return { x: el.x, y: el.y, w, h }
    }
    case 'text': {
      const w = Math.max(10, el.text.length * el.fontSize * 0.6)
      return { x: el.x, y: el.y - el.fontSize, w, h: el.fontSize * 1.3 }
    }
    case 'line':
    case 'arrow':
    case 'freehand': {
      if (el.points.length === 0) return { x: 0, y: 0, w: 0, h: 0 }
      const pad = el.strokeWidth
      let minX = Infinity
      let minY = Infinity
      let maxX = -Infinity
      let maxY = -Infinity
      for (const p of el.points) {
        minX = Math.min(minX, p.x)
        minY = Math.min(minY, p.y)
        maxX = Math.max(maxX, p.x)
        maxY = Math.max(maxY, p.y)
      }
      return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 }
    }
  }
}

export function allBounds(elements: DrawElement[]): Box | null {
  if (elements.length === 0) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const el of elements) {
    const b = boundsOf(el)
    minX = Math.min(minX, b.x)
    minY = Math.min(minY, b.y)
    maxX = Math.max(maxX, b.x + b.w)
    maxY = Math.max(maxY, b.y + b.h)
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

function pointInBounds(p: Pt, b: Box, pad: number): boolean {
  return p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad
}

/** Topmost element under a point, if any. */
export function hitTest(elements: DrawElement[], p: Pt, pad = 6): DrawElement | undefined {
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i]
    const b = boundsOf(el)
    if (el.type === 'ellipse') {
      const rx = b.w / 2
      const ry = b.h / 2
      if (rx <= 0 || ry <= 0) continue
      const dx = (p.x - (b.x + rx)) / (rx + pad)
      const dy = (p.y - (b.y + ry)) / (ry + pad)
      if (dx * dx + dy * dy <= 1) return el
      continue
    }
    if (el.type === 'diamond') {
      const rx = b.w / 2
      const ry = b.h / 2
      if (rx <= 0 || ry <= 0) continue
      const dx = Math.abs(p.x - (b.x + rx)) / (rx + pad)
      const dy = Math.abs(p.y - (b.y + ry)) / (ry + pad)
      if (dx + dy <= 1) return el
      continue
    }
    if (pointInBounds(p, b, pad)) return el
  }
  return undefined
}

/** Immutably translate an element. */
export function moveElement(el: DrawElement, dx: number, dy: number): DrawElement {
  switch (el.type) {
    case 'line':
    case 'arrow':
    case 'freehand':
      return { ...el, points: el.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) }
    default:
      return { ...el, x: el.x + dx, y: el.y + dy }
  }
}

/** Apply a resized box to a box-shaped element (rect/ellipse/diamond/table). */
export function resizeBoxElement(el: BoxElement, box: Box): BoxElement {
  if (el.type === 'table') {
    const cols = Math.max(1, el.rows[0]?.length ?? 1)
    const rows = Math.max(1, el.rows.length)
    return {
      ...el,
      x: box.x,
      y: box.y,
      colW: Math.max(24, box.w / cols),
      rowH: Math.max(16, box.h / rows),
    }
  }
  return { ...el, x: box.x, y: box.y, w: Math.max(0, box.w), h: Math.max(0, box.h) }
}

export function isBoxElement(el: DrawElement): el is BoxElement {
  return el.type === 'rect' || el.type === 'ellipse' || el.type === 'diamond' || el.type === 'table'
}

// ---------------------------------------------------------------------------
// Misc
// ---------------------------------------------------------------------------

/** All user-visible text of a drawing, for search indexing. */
export function drawingSearchText(drawing: DrawingData | undefined): string {
  if (!drawing) return ''
  const parts: string[] = []
  for (const el of drawing.elements) {
    if (el.type === 'text') parts.push(el.text)
    else if (el.type === 'table') {
      for (const row of el.rows) parts.push(...row)
    }
  }
  return parts.join(' ')
}

export function cloneDrawing(drawing: DrawingData): DrawingData {
  try {
    return structuredClone(drawing)
  } catch {
    return JSON.parse(JSON.stringify(drawing)) as DrawingData
  }
}

export type LayerMove = 'front' | 'back' | 'forward' | 'backward'

/** Reorder one element within the stack (later = on top). Pure. */
export function reorderLayer(
  elements: DrawElement[],
  id: string,
  move: LayerMove,
): DrawElement[] {
  const index = elements.findIndex((el) => el.id === id)
  if (index < 0) return elements
  const next = [...elements]
  const [el] = next.splice(index, 1)
  let target: number
  switch (move) {
    case 'front':
      target = next.length
      break
    case 'back':
      target = 0
      break
    case 'forward':
      target = Math.min(next.length, index + 1)
      break
    case 'backward':
      target = Math.max(0, index - 1)
  }
  next.splice(target, 0, el)
  return next
}
