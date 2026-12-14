import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
} from 'react'
import { useId } from 'react'
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BringToFront,
  Circle,
  Copy,
  Diamond,
  FileCode,
  FileImage,
  Hand,
  Maximize2,
  Minus,
  MousePointer2,
  PenLine,
  Plus,
  Redo2,
  SendToBack,
  Square,
  Table,
  Trash2,
  Type,
  Undo2,
} from '@/lib/icons'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import {
  allBounds,
  boundsOf,
  hitTest,
  isBoxElement,
  makeDiamond,
  makeEllipse,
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
  type ElementStyle,
  type LayerMove,
} from '@/lib/drawing'
import type {
  BoxElement,
  DrawElement,
  Pt,
  Sloppiness,
  StrokeStyle,
  TableElement,
} from '@/lib/types'
import { cn, downloadBlob, slugify, uid } from '@/lib/utils'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

type Tool =
  | 'select'
  | 'hand'
  | 'rect'
  | 'ellipse'
  | 'diamond'
  | 'line'
  | 'arrow'
  | 'pencil'
  | 'text'
  | 'table'

const FILL_COLORS = [
  'none',
  '#ffffff',
  '#dbeafe',
  '#dcfce7',
  '#fef9c3',
  '#fee2e2',
  '#ffedd5',
  '#e9d5ff',
  '#cffafe',
  '#e2e8f0',
]

const STROKE_COLORS = [
  '#111827',
  '#2563eb',
  '#16a34a',
  '#d97706',
  '#dc2626',
  '#9333ea',
  '#0e7490',
  '#64748b',
]

const STROKE_WIDTHS = [1, 2, 3.5]

const STROKE_STYLE_OPTIONS: { id: StrokeStyle; label: string; dasharray?: string }[] = [
  { id: 'solid', label: 'Solid' },
  { id: 'dashed', label: 'Dashed', dasharray: '5 3' },
  { id: 'dotted', label: 'Dotted', dasharray: '0.1 4' },
]

const SLOPPINESS_OPTIONS: { id: Sloppiness; label: string; path: string }[] = [
  { id: 'architect', label: 'Architect', path: 'M4 18 L20 6' },
  { id: 'artist', label: 'Artist', path: 'M4 15 Q8 6 12 12 T20 10' },
  { id: 'curved', label: 'Curved', path: 'M4 18 Q12 2 20 16' },
]

const TOOL_HINTS: Record<Tool, string> = {
  select: 'Click an element to select it · drag to move · corners resize · Del removes',
  hand: 'Drag to pan the canvas · mouse wheel pans · Ctrl + wheel zooms',
  rect: 'Drag on the canvas to draw a rectangle',
  ellipse: 'Drag on the canvas to draw an ellipse',
  diamond: 'Drag on the canvas to draw a diamond',
  line: 'Drag to draw a line',
  arrow: 'Drag to draw an arrow',
  pencil: 'Drag to sketch freehand',
  text: 'Click anywhere to place text, then edit it in the inspector',
  table: 'Click anywhere to drop a table — edit cells in the inspector',
}

type CornerId = 'nw' | 'ne' | 'sw' | 'se'

const CORNERS: { id: CornerId; dx: number; dy: number; cursor: string }[] = [
  { id: 'nw', dx: 0, dy: 0, cursor: 'nwse-resize' },
  { id: 'ne', dx: 1, dy: 0, cursor: 'nesw-resize' },
  { id: 'sw', dx: 0, dy: 1, cursor: 'nesw-resize' },
  { id: 'se', dx: 1, dy: 1, cursor: 'nwse-resize' },
]

type DragState =
  | { mode: 'pan'; last: Pt }
  | { mode: 'move'; id: string; start: Pt; orig: DrawElement }
  | { mode: 'resize'; id: string; corner: CornerId; origBounds: { x: number; y: number; w: number; h: number }; orig: BoxElement }
  | { mode: 'draw'; kind: 'rect' | 'ellipse' | 'diamond'; start: Pt }
  | { mode: 'line'; kind: 'line' | 'arrow'; start: Pt }
  | { mode: 'pencil'; points: Pt[] }

interface View {
  scale: number
  x: number
  y: number
}

interface DrawingCanvasProps {
  title: string
  elements: DrawElement[]
  onChange: (elements: DrawElement[]) => void
  dark: boolean
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function pointsToPath(pts: Pt[]): string {
  if (pts.length === 0) return ''
  const segments = pts.map((p) => `${p.x},${p.y}`).join(' L ')
  return `M ${segments}`
}

function arrowHead(points: Pt[], strokeWidth: number) {
  const tip = points[points.length - 1]
  const prev = points[points.length - 2] ?? tip
  const dx = tip.x - prev.x
  const dy = tip.y - prev.y
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  const size = Math.max(10, strokeWidth * 4.5)
  const spread = size * 0.45
  const bx = tip.x - ux * size
  const by = tip.y - uy * size
  return `${tip.x},${tip.y} ${bx - uy * spread},${by + ux * spread} ${bx + uy * spread},${by - ux * spread}`
}

function isDarkInk(fill: string): boolean {
  const hex = fill.replace('#', '')
  const expanded = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) return false
  const r = parseInt(expanded.slice(0, 2), 16)
  const g = parseInt(expanded.slice(2, 4), 16)
  const b = parseInt(expanded.slice(4, 6), 16)
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.25
}

function readableTextColor(fill: string): string {
  const hex = fill.replace('#', '')
  const expanded =
    hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) return '#1f2937'
  const r = parseInt(expanded.slice(0, 2), 16)
  const g = parseInt(expanded.slice(2, 4), 16)
  const b = parseInt(expanded.slice(4, 6), 16)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance < 0.45 ? '#f8fafc' : '#1f2937'
}

function resizeFromCorner(
  orig: { x: number; y: number; w: number; h: number },
  corner: CornerId,
  p: Pt,
) {
  const right = orig.x + orig.w
  const bottom = orig.y + orig.h
  let { x, y, w, h } = orig
  if (corner === 'nw') { x = p.x; y = p.y; w = right - p.x; h = bottom - p.y }
  if (corner === 'ne') { y = p.y; w = p.x - x; h = bottom - p.y }
  if (corner === 'sw') { x = p.x; w = right - p.x; h = p.y - y }
  if (corner === 'se') { w = p.x - x; h = p.y - y }
  if (w < 0) { x += w; w = -w }
  if (h < 0) { y += h; h = -h }
  return { x, y, w: Math.max(8, w), h: Math.max(8, h) }
}

function hasFillProp(el: DrawElement): boolean {
  return 'fill' in el
}

function hasStrokeProp(el: DrawElement): boolean {
  return 'stroke' in el
}

// ---------------------------------------------------------------------------
// Element rendering
// ---------------------------------------------------------------------------

function seededRand(seedStr: string): () => number {
  let h = 2166136261
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return () => {
    h = Math.imul(h ^ (h >>> 15), h | 1)
    h ^= h + Math.imul(h ^ (h >>> 7), h | 61)
    return ((h ^ (h >>> 14)) >>> 0) / 4294967296
  }
}

function strokeDasharrayFor(el: DrawElement): string | undefined {
  if (!('strokeWidth' in el)) return undefined
  const style = 'strokeStyle' in el ? el.strokeStyle : undefined
  if (style === 'dashed') {
    return `${Math.max(6, el.strokeWidth * 4)} ${Math.max(4, el.strokeWidth * 3)}`
  }
  if (style === 'dotted') {
    return `0.1 ${Math.max(3, el.strokeWidth * 2.4)}`
  }
  return undefined
}

function jitterAmount(strokeWidth: number): number {
  return Math.min(3, Math.max(1.4, strokeWidth * 0.9))
}

function jitterPath(rand: () => number, pts: Pt[], amt: number, close = false): string {
  const jittered = pts
    .map((p) => `${p.x + (rand() - 0.5) * 2 * amt},${p.y + (rand() - 0.5) * 2 * amt}`)
    .join(' L ')
  return `M ${jittered}${close ? ' Z' : ''}`
}

function boxPerimeterPoints(x: number, y: number, w: number, h: number): Pt[] {
  return [
    { x, y },
    { x: x + w / 2, y },
    { x: x + w, y },
    { x: x + w, y: y + h / 2 },
    { x: x + w, y: y + h },
    { x: x + w / 2, y: y + h },
    { x, y: y + h },
    { x, y: y + h / 2 },
  ]
}

function ellipsePerimeterPoints(el: { x: number; y: number; w: number; h: number }): Pt[] {
  const cx = el.x + el.w / 2
  const cy = el.y + el.h / 2
  const segments = 14
  return Array.from({ length: segments }, (_, i) => {
    const a = (i / segments) * Math.PI * 2
    return { x: cx + Math.cos(a) * (el.w / 2), y: cy + Math.sin(a) * (el.h / 2) }
  })
}

function diamondPerimeterPoints(el: { x: number; y: number; w: number; h: number }): Pt[] {
  const cx = el.x + el.w / 2
  const cy = el.y + el.h / 2
  return [
    { x: cx, y: el.y },
    { x: (cx + el.x + el.w) / 2, y: (el.y + cy) / 2 },
    { x: el.x + el.w, y: cy },
    { x: (cx + el.x + el.w) / 2, y: (cy + el.y + el.h) / 2 },
    { x: cx, y: el.y + el.h },
    { x: (el.x + cx) / 2, y: (cy + el.y + el.h) / 2 },
    { x: el.x, y: cy },
    { x: (el.x + cx) / 2, y: (el.y + cy) / 2 },
  ]
}

function jitterLinePoints(rand: () => number, pts: Pt[], amt: number): Pt[] {
  const out: Pt[] = []
  pts.forEach((p, i) => {
    out.push(p)
    const next = pts[i + 1]
    if (next) {
      const dist = Math.hypot(next.x - p.x, next.y - p.y)
      if (dist > 28) {
        const ux = (next.x - p.x) / dist
        const uy = (next.y - p.y) / dist
        const off = (rand() - 0.5) * 2 * amt
        out.push({ x: (p.x + next.x) / 2 - uy * off, y: (p.y + next.y) / 2 + ux * off })
      }
    }
  })
  return out
}

function smoothPath(pts: Pt[]): string {
  if (pts.length === 0) return ''
  if (pts.length < 3) return pointsToPath(pts)
  let d = `M ${pts[0].x} ${pts[0].y}`
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i].x + pts[i + 1].x) / 2
    const midY = (pts[i].y + pts[i + 1].y) / 2
    d += ` Q ${pts[i].x} ${pts[i].y} ${midX} ${midY}`
  }
  const last = pts[pts.length - 1]
  return `${d} L ${last.x} ${last.y}`
}

function renderTable(el: TableElement): ReactElement {
  const { w, h } = tableSize(el)
  const fontSize = Math.max(10, el.rowH * 0.38)
  const textColor = readableTextColor(el.fill)
  const dash = strokeDasharrayFor(el)
  const artist = el.sloppiness === 'artist'
  const rand = seededRand(el.id)
  const amt = jitterAmount(el.strokeWidth)
  const gridStroke = el.strokeWidth * 0.6
  const linecap = el.strokeStyle === 'dotted' ? 'round' : undefined
  return (
    <g key={el.id} opacity={el.opacity}>
      {artist ? (
        <path
          d={jitterPath(rand, boxPerimeterPoints(el.x, el.y, w, h), amt, true)}
          fill={el.fill}
          stroke={el.stroke}
          strokeWidth={el.strokeWidth}
          strokeDasharray={dash}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : (
        <rect
          x={el.x}
          y={el.y}
          width={w}
          height={h}
          fill={el.fill}
          stroke={el.stroke}
          strokeWidth={el.strokeWidth}
          strokeDasharray={dash}
          strokeLinecap={linecap}
        />
      )}
      {el.rows.map((row, r) =>
        row.map((cell, c) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: table cells are addressed by position
          <g key={`${r}-${c}`}>
            {c > 0 &&
              (artist ? (
                <path
                  d={jitterPath(
                    rand,
                    [
                      { x: el.x + c * el.colW, y: el.y + r * el.rowH },
                      { x: el.x + c * el.colW, y: el.y + (r + 1) * el.rowH },
                    ],
                    amt,
                  )}
                  fill="none"
                  stroke={el.stroke}
                  strokeWidth={gridStroke}
                  strokeDasharray={dash}
                  strokeLinecap="round"
                  opacity={0.55}
                />
              ) : (
                <line
                  x1={el.x + c * el.colW}
                  y1={el.y + r * el.rowH}
                  x2={el.x + c * el.colW}
                  y2={el.y + (r + 1) * el.rowH}
                  stroke={el.stroke}
                  strokeWidth={gridStroke}
                  strokeDasharray={dash}
                  strokeLinecap={linecap}
                  opacity={0.55}
                />
              ))}
            {r > 0 &&
              (artist ? (
                <path
                  d={jitterPath(
                    rand,
                    [
                      { x: el.x + c * el.colW, y: el.y + r * el.rowH },
                      { x: el.x + (c + 1) * el.colW, y: el.y + r * el.rowH },
                    ],
                    amt,
                  )}
                  fill="none"
                  stroke={el.stroke}
                  strokeWidth={gridStroke}
                  strokeDasharray={dash}
                  strokeLinecap="round"
                  opacity={0.55}
                />
              ) : (
                <line
                  x1={el.x + c * el.colW}
                  y1={el.y + r * el.rowH}
                  x2={el.x + (c + 1) * el.colW}
                  y2={el.y + r * el.rowH}
                  stroke={el.stroke}
                  strokeWidth={gridStroke}
                  strokeDasharray={dash}
                  strokeLinecap={linecap}
                  opacity={0.55}
                />
              ))}
            <text
              x={el.x + c * el.colW + 10}
              y={el.y + r * el.rowH + el.rowH / 2 + fontSize * 0.36}
              fontSize={fontSize}
              fontWeight={r === 0 ? 600 : 400}
              fill={textColor}
            >
              {cell}
            </text>
          </g>
        )),
      )}
    </g>
  )
}

function renderElement(el: DrawElement, dark: boolean): ReactElement {
  const dash = strokeDasharrayFor(el)
  switch (el.type) {
    case 'rect': {
      if (el.sloppiness === 'artist') {
        return (
          <path
            key={el.id}
            d={jitterPath(
              seededRand(el.id),
              boxPerimeterPoints(el.x, el.y, el.w, el.h),
              jitterAmount(el.strokeWidth),
              true,
            )}
            fill={el.fill}
            stroke={el.stroke}
            strokeWidth={el.strokeWidth}
            strokeDasharray={dash}
            strokeLinejoin="round"
            strokeLinecap="round"
            opacity={el.opacity}
          />
        )
      }
      return (
        <rect
          key={el.id}
          x={el.x}
          y={el.y}
          width={el.w}
          height={el.h}
          rx={3}
          fill={el.fill}
          stroke={el.stroke}
          strokeWidth={el.strokeWidth}
          strokeDasharray={dash}
          strokeLinecap={el.strokeStyle === 'dotted' ? 'round' : undefined}
          opacity={el.opacity}
        />
      )
    }
    case 'ellipse': {
      if (el.sloppiness === 'artist') {
        return (
          <path
            key={el.id}
            d={jitterPath(
              seededRand(el.id),
              ellipsePerimeterPoints(el),
              jitterAmount(el.strokeWidth),
              true,
            )}
            fill={el.fill}
            stroke={el.stroke}
            strokeWidth={el.strokeWidth}
            strokeDasharray={dash}
            strokeLinejoin="round"
            strokeLinecap="round"
            opacity={el.opacity}
          />
        )
      }
      return (
        <ellipse
          key={el.id}
          cx={el.x + el.w / 2}
          cy={el.y + el.h / 2}
          rx={el.w / 2}
          ry={el.h / 2}
          fill={el.fill}
          stroke={el.stroke}
          strokeWidth={el.strokeWidth}
          strokeDasharray={dash}
          strokeLinecap={el.strokeStyle === 'dotted' ? 'round' : undefined}
          opacity={el.opacity}
        />
      )
    }
    case 'diamond': {
      const cx = el.x + el.w / 2
      const cy = el.y + el.h / 2
      if (el.sloppiness === 'artist') {
        return (
          <path
            key={el.id}
            d={jitterPath(
              seededRand(el.id),
              diamondPerimeterPoints(el),
              jitterAmount(el.strokeWidth),
              true,
            )}
            fill={el.fill}
            stroke={el.stroke}
            strokeWidth={el.strokeWidth}
            strokeDasharray={dash}
            strokeLinejoin="round"
            strokeLinecap="round"
            opacity={el.opacity}
          />
        )
      }
      return (
        <polygon
          key={el.id}
          points={`${cx},${el.y} ${el.x + el.w},${cy} ${cx},${el.y + el.h} ${el.x},${cy}`}
          fill={el.fill}
          stroke={el.stroke}
          strokeWidth={el.strokeWidth}
          strokeDasharray={dash}
          strokeLinecap={el.strokeStyle === 'dotted' ? 'round' : undefined}
          opacity={el.opacity}
        />
      )
    }
    case 'line':
    case 'arrow': {
      let d: string
      if (el.sloppiness === 'curved') {
        d = smoothPath(el.points)
      } else if (el.sloppiness === 'artist') {
        d = pointsToPath(jitterLinePoints(seededRand(el.id), el.points, jitterAmount(el.strokeWidth)))
      } else {
        d = pointsToPath(el.points)
      }
      return (
        <g key={el.id} opacity={el.opacity}>
          <path
            d={d}
            fill="none"
            stroke={el.stroke}
            strokeWidth={el.strokeWidth}
            strokeDasharray={dash}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {el.type === 'arrow' && el.points.length >= 2 && (
            <polygon points={arrowHead(el.points, el.strokeWidth)} fill={el.stroke} />
          )}
        </g>
      )
    }
    case 'freehand': {
      const d =
        el.sloppiness === 'curved' ? smoothPath(el.points) : pointsToPath(el.points)
      return (
        <path
          key={el.id}
          d={d}
          fill="none"
          stroke={el.stroke}
          strokeWidth={el.strokeWidth}
          strokeDasharray={dash}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={el.opacity}
        />
      )
    }
    case 'text':
      return (
        <text
          key={el.id}
          x={el.x}
          y={el.y}
          fontSize={el.fontSize}
          fontWeight={500}
          fill={dark && isDarkInk(el.fill) ? '#f8fafc' : el.fill}
          opacity={el.opacity}
        >
          {el.text || ' '}
        </text>
      )
    case 'table':
      return renderTable(el)
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function DrawingCanvas({ title, elements, onChange, dark }: DrawingCanvasProps) {
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, '')
  const gridId = `typery-grid-${reactId}`

  const containerRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const dragRef = useRef<DragState | null>(null)
  const interactingRef = useRef(false)
  const spaceRef = useRef(false)
  const viewRef = useRef<View>({ scale: 1, x: 0, y: 0 })

  const [tool, setTool] = useState<Tool>('select')
  const [fill, setFill] = useState('#bfdbfe')
  const [stroke, setStroke] = useState('#2563eb')
  const [strokeWidth, setStrokeWidth] = useState(2)
  const [strokeStyle, setStrokeStyle] = useState<StrokeStyle>('solid')
  const [sloppiness, setSloppiness] = useState<Sloppiness>('architect')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [working, setWorking] = useState<DrawElement[]>(elements)
  const [draftEl, setDraftEl] = useState<DrawElement | null>(null)
  const [past, setPast] = useState<DrawElement[][]>([])
  const [future, setFuture] = useState<DrawElement[][]>([])
  const [view, setViewState] = useState<View>({ scale: 1, x: 0, y: 0 })
  const [spaceDown, setSpaceDown] = useState(false)

  const workingRef = useRef(working)
  workingRef.current = working
  const selectedIdRef = useRef(selectedId)
  selectedIdRef.current = selectedId

  const setView = useCallback((next: View | ((v: View) => View)) => {
    setViewState((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next
      viewRef.current = resolved
      return resolved
    })
  }, [])

  // Sync from props when not actively drawing/moving.
  useEffect(() => {
    if (!interactingRef.current) setWorking(elements)
  }, [elements])

  const currentStyle = useCallback((): ElementStyle => {
    return { fill, stroke, strokeWidth, strokeStyle, sloppiness }
  }, [fill, stroke, strokeWidth, strokeStyle, sloppiness])

  const commit = useCallback(
    (next: DrawElement[], prev?: DrawElement[]) => {
      setPast((p) => [...p.slice(-49), prev ?? workingRef.current])
      setFuture([])
      setWorking(next)
      onChange(next)
    },
    [onChange],
  )

  // -- view helpers ----------------------------------------------------------

  const fitView = useCallback(() => {
    const container = containerRef.current
    const bounds = allBounds(workingRef.current)
    if (!container || !bounds) {
      setView({ scale: 1, x: 0, y: 0 })
      return
    }
    const cw = container.clientWidth || 800
    const ch = container.clientHeight || 600
    const scale = Math.min(
      1.25,
      Math.max(0.05, Math.min(cw / (bounds.w + 96), ch / (bounds.h + 96)) || 1),
    )
    setView({
      scale,
      x: (cw - bounds.w * scale) / 2 - bounds.x * scale,
      y: (ch - bounds.h * scale) / 2 - bounds.y * scale,
    })
  }, [setView])

  const zoomAtScreen = useCallback(
    (sx: number, sy: number, nextScaleRaw: number) => {
      const v = viewRef.current
      const scale = Math.min(4, Math.max(0.05, nextScaleRaw))
      const cx = (sx - v.x) / v.scale
      const cy = (sy - v.y) / v.scale
      setView({ scale, x: sx - cx * scale, y: sy - cy * scale })
    },
    [setView],
  )

  useLayoutEffect(() => {
    // Fit once on mount (component is remounted per note via key).
    fitView()
  }, [fitView])

  // Wheel: pan / ctrl-zoom. Native listener so we can preventDefault.
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      const px = e.clientX - rect.left
      const py = e.clientY - rect.top
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * 0.002)
        zoomAtScreen(px, py, viewRef.current.scale * factor)
      } else {
        setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }))
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [setView, zoomAtScreen])

  // -- coordinate conversion ---------------------------------------------------

  const toCanvasPoint = useCallback((clientX: number, clientY: number): Pt => {
    const rect = svgRef.current?.getBoundingClientRect()
    const v = viewRef.current
    return {
      x: (clientX - (rect?.left ?? 0) - v.x) / v.scale,
      y: (clientY - (rect?.top ?? 0) - v.y) / v.scale,
    }
  }, [])

  // -- history -----------------------------------------------------------------

  const undo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p
      const prev = p[p.length - 1]
      setFuture((f) => [...f, workingRef.current])
      setWorking(prev)
      onChange(prev)
      return p.slice(0, -1)
    })
  }, [onChange])

  const redo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f
      const next = f[f.length - 1]
      setPast((p) => [...p, workingRef.current])
      setWorking(next)
      onChange(next)
      return f.slice(0, -1)
    })
  }, [onChange])

  const deleteSelected = useCallback(() => {
    const id = selectedIdRef.current
    if (!id) return
    commit(workingRef.current.filter((el) => el.id !== id))
    setSelectedId(null)
  }, [commit])

  const duplicateSelected = useCallback(() => {
    const id = selectedIdRef.current
    const el = workingRef.current.find((e) => e.id === id)
    if (!el) return
    let copy: DrawElement
    try {
      copy = structuredClone(el) as DrawElement
    } catch {
      copy = JSON.parse(JSON.stringify(el)) as DrawElement
    }
    copy = moveElement({ ...copy, id: uid() }, 18, 18)
    commit([...workingRef.current, copy])
    setSelectedId(copy.id)
  }, [commit])

  // -- keyboard ------------------------------------------------------------------

  useEffect(() => {
    const isTyping = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
    }
    const down = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        spaceRef.current = true
        setSpaceDown(true)
      }
      if (isTyping(e)) return
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIdRef.current) {
        e.preventDefault()
        deleteSelected()
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        duplicateSelected()
      } else if (e.key === 'Escape') {
        setSelectedId(null)
        setTool('select')
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        spaceRef.current = false
        setSpaceDown(false)
      }
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [deleteSelected, duplicateSelected, redo, undo])

  // -- pointer interaction ---------------------------------------------------------

  const makeShape = (kind: 'rect' | 'ellipse' | 'diamond', at: Pt): DrawElement => {
    const style = currentStyle()
    if (kind === 'rect') return makeRect(at, style)
    if (kind === 'ellipse') return makeEllipse(at, style)
    return makeDiamond(at, style)
  }

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const p = toCanvasPoint(e.clientX, e.clientY)
    if (e.button === 1 || spaceRef.current || tool === 'hand') {
      dragRef.current = { mode: 'pan', last: { x: e.clientX, y: e.clientY } }
      interactingRef.current = true
      svgRef.current?.setPointerCapture?.(e.pointerId)
      return
    }
    if (e.button !== 0) return
    svgRef.current?.setPointerCapture?.(e.pointerId)
    interactingRef.current = true
    switch (tool) {
      case 'select': {
        const hit = hitTest(workingRef.current, p)
        if (hit) {
          setSelectedId(hit.id)
          dragRef.current = { mode: 'move', id: hit.id, start: p, orig: hit }
        } else {
          setSelectedId(null)
        }
        break
      }
      case 'rect':
      case 'ellipse':
      case 'diamond':
        dragRef.current = { mode: 'draw', kind: tool, start: p }
        setDraftEl(makeShape(tool, p))
        break
      case 'line':
      case 'arrow':
        dragRef.current = { mode: 'line', kind: tool, start: p }
        setDraftEl(makeLine(tool, [p, p], currentStyle()))
        break
      case 'pencil':
        dragRef.current = { mode: 'pencil', points: [p] }
        setDraftEl(makeFreehand([p], currentStyle()))
        break
      case 'text': {
        const el = makeText(p, dark && isDarkInk(fill) ? '#f8fafc' : fill)
        commit([...workingRef.current, el])
        setSelectedId(el.id)
        setTool('select')
        interactingRef.current = false
        break
      }
      case 'table': {
        const el = makeTable(
          p,
          fill === 'none' ? '#ffffff' : fill,
          stroke,
          strokeWidth,
          strokeStyle,
          sloppiness,
        )
        commit([...workingRef.current, el])
        setSelectedId(el.id)
        setTool('select')
        interactingRef.current = false
        break
      }
      default:
        break
    }
  }

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const p = toCanvasPoint(e.clientX, e.clientY)
    switch (drag.mode) {
      case 'pan': {
        const dx = e.clientX - drag.last.x
        const dy = e.clientY - drag.last.y
        drag.last = { x: e.clientX, y: e.clientY }
        setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }))
        break
      }
      case 'move': {
        const dx = p.x - drag.start.x
        const dy = p.y - drag.start.y
        setWorking((prev) =>
          prev.map((el) => (el.id === drag.id ? moveElement(drag.orig, dx, dy) : el)),
        )
        break
      }
      case 'resize': {
        const box = resizeFromCorner(drag.origBounds, drag.corner, p)
        setWorking((prev) =>
          prev.map((el) => (el.id === drag.id ? resizeBoxElement(drag.orig, box) : el)),
        )
        break
      }
      case 'draw': {
        const box = normalizeBox(drag.start, p)
        setDraftEl((d) => (d ? ({ ...d, ...box } as DrawElement) : d))
        break
      }
      case 'line':
        setDraftEl((d) =>
          d && (d.type === 'line' || d.type === 'arrow') ? { ...d, points: [drag.start, p] } : d,
        )
        break
      case 'pencil': {
        const last = drag.points[drag.points.length - 1]
        if (last && Math.hypot(p.x - last.x, p.y - last.y) > 1.5) {
          drag.points = [...drag.points, p]
          const points = drag.points
          setDraftEl((d) => (d ? { ...d, points } : d))
        }
        break
      }
    }
  }

  const endDrag = () => {
    const drag = dragRef.current
    dragRef.current = null
    interactingRef.current = false
    if (!drag) return
    switch (drag.mode) {
      case 'move':
      case 'resize': {
        const prevState = workingRef.current.map((el) => (el.id === drag.id ? drag.orig : el))
        commit(workingRef.current, prevState)
        break
      }
      case 'draw': {
        const draftBounds = draftEl ? boundsOf(draftEl) : null
        if (draftEl && draftBounds && draftBounds.w >= 4 && draftBounds.h >= 4) {
          commit([...workingRef.current, draftEl])
          setSelectedId(draftEl.id)
          setTool('select')
        }
        setDraftEl(null)
        break
      }
      case 'line':
      case 'pencil': {
        const points = drag.mode === 'pencil' ? drag.points : draftEl && 'points' in draftEl ? draftEl.points : []
        if (draftEl && points.length >= 2) {
          const dist =
            drag.mode === 'pencil'
              ? 0
              : Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y)
          if (drag.mode === 'pencil' || dist > 4) {
            commit([...workingRef.current, draftEl])
            setSelectedId(draftEl.id)
            setTool('select')
          }
        }
        setDraftEl(null)
        break
      }
      case 'pan':
        break
    }
  }

  const onDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const p = toCanvasPoint(e.clientX, e.clientY)
    const hit = hitTest(workingRef.current, p)
    if (hit?.type === 'text') {
      setSelectedId(hit.id)
      requestAnimationFrame(() => {
        document.getElementById('typery-drawing-text-input')?.focus()
      })
    }
  }

  const onResizeHandleDown = (
    e: React.PointerEvent,
    corner: CornerId,
    el: BoxElement,
  ) => {
    e.stopPropagation()
    e.preventDefault()
    interactingRef.current = true
    dragRef.current = {
      mode: 'resize',
      id: el.id,
      corner,
      origBounds: boundsOf(el),
      orig: el,
    }
    svgRef.current?.setPointerCapture?.(e.pointerId)
  }

  // -- inspector / style application ---------------------------------------------

  const selected = working.find((el) => el.id === selectedId) ?? null

  // Keep palette picks in sync when selection changes.
  useEffect(() => {
    const el = workingRef.current.find((x) => x.id === selectedId)
    if (!el) return
    if (hasFillProp(el) && 'fill' in el) setFill(el.fill)
    if (hasStrokeProp(el) && 'stroke' in el) {
      setStroke(el.stroke)
      setStrokeStyle(el.strokeStyle ?? 'solid')
      setSloppiness(el.sloppiness ?? 'architect')
    }
  }, [selectedId])

  const applyStyle = (patch: Partial<DrawElement>) => {
    if (!selected) return
    const next = workingRef.current.map((el) =>
      el.id === selected.id ? ({ ...el, ...patch } as DrawElement) : el,
    )
    commit(next)
  }

  /** Live edit (no undo entry per keystroke) for text/table cells. */
  const applyLive = (mapFn: (el: DrawElement) => DrawElement) => {
    const sel = selectedIdRef.current
    if (!sel) return
    const next = workingRef.current.map((el) => (el.id === sel ? mapFn(el) : el))
    setWorking(next)
    onChange(next)
  }

  const pickFill = (color: string) => {
    setFill(color)
    if (selected && hasFillProp(selected)) applyStyle({ fill: color })
  }

  const pickStroke = (color: string) => {
    setStroke(color)
    if (selected && hasStrokeProp(selected)) applyStyle({ stroke: color })
  }

  const pickWidth = (w: number) => {
    setStrokeWidth(w)
    if (selected && hasStrokeProp(selected)) applyStyle({ strokeWidth: w })
  }

  const pickStrokeStyle = (value: StrokeStyle) => {
    setStrokeStyle(value)
    if (selected && hasStrokeProp(selected)) applyStyle({ strokeStyle: value })
  }

  const pickSloppiness = (value: Sloppiness) => {
    setSloppiness(value)
    if (selected && hasStrokeProp(selected)) applyStyle({ sloppiness: value })
  }

  const applyLayer = (move: LayerMove) => {
    if (!selectedIdRef.current) return
    commit(reorderLayer(workingRef.current, selectedIdRef.current, move))
  }

  const updateTableCell = (r: number, c: number, value: string) => {
    applyLive((el) => {
      if (el.type !== 'table') return el
      const rows = el.rows.map((row, ri) =>
        ri === r ? row.map((cell, ci) => (ci === c ? value : cell)) : row,
      )
      return { ...el, rows }
    })
  }

  const updateTableSize = (dr: number, dc: number) => {
    applyLive((el) => {
      if (el.type !== 'table') return el
      const cols = Math.max(1, (el.rows[0]?.length ?? 1) + dc)
      const rowsCount = Math.max(1, el.rows.length + dr)
      const rows: string[][] = []
      for (let r = 0; r < rowsCount; r++) {
        const row: string[] = []
        for (let c = 0; c < cols; c++) row.push(el.rows[r]?.[c] ?? '')
        rows.push(row)
      }
      return { ...el, rows }
    })
  }

  // -- export -----------------------------------------------------------------------

  const buildExportSvg = (): { svg: string; w: number; h: number } | null => {
    const svg = svgRef.current
    if (!svg) return null
    const clone = svg.cloneNode(true) as unknown as SVGSVGElement
    clone.querySelectorAll('[data-export="exclude"]').forEach((n) => {
      n.remove()
    })
    const content = clone.querySelector('[data-export="content"]')
    content?.removeAttribute('transform')

    const bounds = allBounds(workingRef.current) ?? { x: 0, y: 0, w: 800, h: 600 }
    const pad = 32
    const vx = bounds.x - pad
    const vy = bounds.y - pad
    const vw = Math.max(1, bounds.w + pad * 2)
    const vh = Math.max(1, bounds.h + pad * 2)
    clone.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vh}`)
    clone.setAttribute('width', String(Math.round(vw)))
    clone.setAttribute('height', String(Math.round(vh)))
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    clone.setAttribute('font-family', 'Manrope, system-ui, sans-serif')
    clone.removeAttribute('class')
    clone.removeAttribute('style')

    if (content) {
      const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
      bg.setAttribute('x', String(vx))
      bg.setAttribute('y', String(vy))
      bg.setAttribute('width', String(vw))
      bg.setAttribute('height', String(vh))
      bg.setAttribute('fill', dark ? '#18181b' : '#ffffff')
      content.insertBefore(bg, content.firstChild)
    }
    const str = new XMLSerializer().serializeToString(clone)
    return { svg: str, w: vw, h: vh }
  }

  const exportSvg = () => {
    const built = buildExportSvg()
    if (!built) return
    downloadBlob(new Blob([built.svg], { type: 'image/svg+xml' }), `${slugify(title)}.svg`)
    toast.success('SVG downloaded.')
  }

  const exportPng = () => {
    const built = buildExportSvg()
    if (!built) return
    const url = URL.createObjectURL(new Blob([built.svg], { type: 'image/svg+xml' }))
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(2, 2400 / Math.max(built.w, built.h))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(built.w * scale))
      canvas.height = Math.max(1, Math.round(built.h * scale))
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.fillStyle = dark ? '#18181b' : '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        canvas.toBlob((blob) => {
          if (blob) {
            downloadBlob(blob, `${slugify(title)}.png`)
            toast.success('PNG downloaded.')
          }
        }, 'image/png')
      }
      URL.revokeObjectURL(url)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      toast.error('PNG export failed — try SVG instead.')
    }
    img.src = url
  }

  // -- render ------------------------------------------------------------------------

  const toolButtons: { id: Tool; icon: typeof Square; label: string }[] = [
    { id: 'select', icon: MousePointer2, label: 'Select tool' },
    { id: 'hand', icon: Hand, label: 'Pan canvas' },
    { id: 'rect', icon: Square, label: 'Rectangle' },
    { id: 'ellipse', icon: Circle, label: 'Ellipse' },
    { id: 'diamond', icon: Diamond, label: 'Diamond' },
    { id: 'line', icon: Minus, label: 'Line' },
    { id: 'arrow', icon: ArrowRight, label: 'Arrow' },
    { id: 'pencil', icon: PenLine, label: 'Pencil' },
    { id: 'text', icon: Type, label: 'Text' },
    { id: 'table', icon: Table, label: 'Table' },
  ]

  const cursorClass =
    tool === 'hand' || spaceDown
      ? 'cursor-grab active:cursor-grabbing'
      : tool === 'select'
        ? 'cursor-default'
        : 'cursor-crosshair'

  const showFillRow =
    selected != null ? hasFillProp(selected) : ['rect', 'ellipse', 'diamond', 'text', 'table'].includes(tool)
  const showStrokeRow =
    selected != null
      ? hasStrokeProp(selected)
      : ['rect', 'ellipse', 'diamond', 'line', 'arrow', 'pencil', 'table'].includes(tool)

  const selectedBounds = selected ? boundsOf(selected) : null
  const selectedIndex = selected ? working.findIndex((el) => el.id === selected.id) : -1
  const renderList = draftEl ? [...working, draftEl] : working

  const zoomButtonsCenter = () => {
    const c = containerRef.current
    if (!c) return { x: 0, y: 0 }
    const r = c.getBoundingClientRect()
    return { x: r.width / 2, y: r.height / 2 }
  }

  return (
    <div
      ref={containerRef}
      data-testid="drawing-canvas"
      className="relative h-full w-full overflow-hidden bg-background"
    >
      <svg
        ref={svgRef}
        className={cn('h-full w-full touch-none select-none', cursorClass)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={onDoubleClick}
        aria-label="Drawing canvas"
        role="application"
      >
        <defs>
          <pattern id={gridId} width={24} height={24} patternUnits="userSpaceOnUse">
            <circle cx={1.2} cy={1.2} r={1.2} fill={dark ? '#3f3f46' : '#d4d4d8'} />
          </pattern>
        </defs>
        <g data-export="content" transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
          <rect
            data-export="exclude"
            x={-20000}
            y={-20000}
            width={40000}
            height={40000}
            fill={`url(#${gridId})`}
          />
          {renderList.map((el) => renderElement(el, dark))}

          {selected && selectedBounds && !draftEl && (
            <g data-export="exclude">
              <rect
                x={selectedBounds.x - 8}
                y={selectedBounds.y - 8}
                width={selectedBounds.w + 16}
                height={selectedBounds.h + 16}
                fill="none"
                stroke="#3b82f6"
                strokeWidth={1.5 / view.scale}
                strokeDasharray={`${6 / view.scale} ${4 / view.scale}`}
                pointerEvents="none"
              />
              {isBoxElement(selected) &&
                CORNERS.map((corner) => {
                  const size = 10 / view.scale
                  const cx = selectedBounds.x + corner.dx * selectedBounds.w - size / 2
                  const cy = selectedBounds.y + corner.dy * selectedBounds.h - size / 2
                  return (
                    <rect
                      key={corner.id}
                      x={cx}
                      y={cy}
                      width={size}
                      height={size}
                      fill="#ffffff"
                      stroke="#3b82f6"
                      strokeWidth={1.5 / view.scale}
                      style={{ cursor: corner.cursor }}
                      onPointerDown={(e) => onResizeHandleDown(e, corner.id, selected)}
                    />
                  )
                })}
            </g>
          )}
        </g>
      </svg>

      {/* Empty state */}
      {working.length === 0 && !draftEl && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="flex flex-col items-center gap-2 text-center">
            <PenLine className="size-10 text-muted-foreground" />
            <p className="text-sm font-medium">Blank board</p>
            <p className="max-w-xs text-xs text-muted-foreground">
              Pick a shape tool above and drag on the canvas — rectangles, arrows,
              freehand sketches, text and tables are all fair game.
            </p>
          </div>
        </div>
      )}

      {/* Control panel — tools, canvas, inspector, style, layers and export in one place */}
      <div className="absolute top-3 right-3 bottom-3 z-10 flex w-52 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-xl border bg-background/95 shadow-md backdrop-blur max-sm:top-auto max-sm:right-3 max-sm:bottom-3 max-sm:left-3 max-sm:h-auto max-sm:max-h-[54vh] max-sm:w-auto">
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          {/* Tools */}
          <section>
            <p className="mb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Tools
            </p>
            <div className="grid grid-cols-5 gap-0.5">
              {toolButtons.map(({ id, icon: Icon, label }) => (
                <Button
                  key={id}
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={label}
                  title={label}
                  aria-pressed={tool === id}
                  onClick={() => setTool(id)}
                  className={cn(
                    'w-full rounded-lg',
                    tool === id && 'bg-accent text-accent-foreground',
                  )}
                >
                  <Icon />
                </Button>
              ))}
            </div>
            <div className="mt-1 flex gap-0.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Undo"
                title="Undo (Ctrl+Z)"
                disabled={past.length === 0}
                onClick={undo}
                className="flex-1 rounded-lg"
              >
                <Undo2 /> Undo
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Redo"
                title="Redo (Ctrl+Shift+Z)"
                disabled={future.length === 0}
                onClick={redo}
                className="flex-1 rounded-lg"
              >
                <Redo2 /> Redo
              </Button>
            </div>
          </section>

          {/* Canvas zoom */}
          <section className="border-t pt-3">
            <p className="mb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Canvas
            </p>
            <div className="flex items-center gap-0.5">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Zoom out"
                className="rounded-lg"
                onClick={() => {
                  const c = zoomButtonsCenter()
                  zoomAtScreen(c.x, c.y, viewRef.current.scale / 1.2)
                }}
              >
                <Minus />
              </Button>
              <button
                type="button"
                aria-label="Reset zoom to 100%"
                onClick={() => {
                  const c = zoomButtonsCenter()
                  zoomAtScreen(c.x, c.y, 1)
                }}
                className="flex-1 rounded-md text-xs font-medium tabular-nums transition-colors hover:bg-accent"
              >
                {Math.round(view.scale * 100)}%
              </button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Zoom in"
                className="rounded-lg"
                onClick={() => {
                  const c = zoomButtonsCenter()
                  zoomAtScreen(c.x, c.y, viewRef.current.scale * 1.2)
                }}
              >
                <Plus />
              </Button>
              <Separator orientation="vertical" className="mx-1 h-5" />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Fit view to content"
                title="Fit view to content"
                className="rounded-lg"
                onClick={fitView}
              >
                <Maximize2 />
              </Button>
            </div>
          </section>

          {/* Inspector: text element */}
          {selected?.type === 'text' && (
            <section className="space-y-2 border-t pt-3">
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                Text
              </p>
              <Textarea
                id="typery-drawing-text-input"
                value={selected.text}
                aria-label="Text content"
                rows={2}
                className="min-h-12 text-sm"
                onChange={(e) =>
                  applyLive((el) => (el.type === 'text' ? { ...el, text: e.target.value } : el))
                }
              />
              <label className="block text-xs text-muted-foreground">
                Size: {selected.fontSize}px
                <input
                  type="range"
                  min={10}
                  max={72}
                  value={selected.fontSize}
                  aria-label="Font size"
                  className="mt-1 w-full accent-primary"
                  onChange={(e) =>
                    applyStyle({ fontSize: Number(e.target.value) } as Partial<DrawElement>)
                  }
                />
              </label>
            </section>
          )}

          {/* Inspector: table element */}
          {selected?.type === 'table' && (
            <section className="space-y-2 border-t pt-3">
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                Table
              </p>
              <div
                className="grid gap-1"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(1, selected.rows[0]?.length ?? 1)}, minmax(0, 1fr))`,
                }}
              >
                {selected.rows.flatMap((row, r) =>
                  row.map((cell, c) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: table cells are addressed by position
                    <Input key={`${r}-${c}`}
                      value={cell}
                      aria-label={`Cell row ${r + 1}, column ${c + 1}`}
                      className={cn('h-7 px-1.5 text-xs', r === 0 && 'font-semibold')}
                      onChange={(e) => updateTableCell(r, c, e.target.value)}
                    />
                  )),
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                <Button type="button" variant="outline" size="sm" onClick={() => updateTableSize(1, 0)}>
                  <Plus /> Row
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => updateTableSize(0, 1)}>
                  <Plus /> Column
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={selected.rows.length <= 1}
                  onClick={() => updateTableSize(-1, 0)}
                >
                  <Minus /> Row
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={(selected.rows[0]?.length ?? 0) <= 1}
                  onClick={() => updateTableSize(0, -1)}
                >
                  <Minus /> Column
                </Button>
              </div>
            </section>
          )}

          {/* Stroke color */}
          {showStrokeRow && (
            <section className="border-t pt-3">
              <p className="mb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                Stroke
              </p>
              <div className="flex flex-wrap items-center gap-1">
                {STROKE_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Stroke ${color}`}
                    aria-pressed={stroke === color}
                    onClick={() => pickStroke(color)}
                    className={cn(
                      'size-5 rounded-md border border-black/15 transition-transform hover:scale-110',
                      stroke === color && 'ring-2 ring-ring ring-offset-2 ring-offset-background',
                    )}
                    style={{ backgroundColor: color }}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom stroke color"
                  value={stroke}
                  onChange={(e) => pickStroke(e.target.value)}
                  className="h-5 w-7 cursor-pointer rounded border border-black/15 p-0"
                />
              </div>
            </section>
          )}

          {/* Background (fill) */}
          {showFillRow && (
            <section className="border-t pt-3">
              <p className="mb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                Background
              </p>
              <div className="flex flex-wrap gap-1">
                {FILL_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={color === 'none' ? 'No fill' : `Fill ${color}`}
                    aria-pressed={fill === color}
                    onClick={() => pickFill(color)}
                    className={cn(
                      'size-5 rounded-md border border-black/15 transition-transform hover:scale-110',
                      fill === color && 'ring-2 ring-ring ring-offset-2 ring-offset-background',
                    )}
                    style={
                      color === 'none'
                        ? {
                            background:
                              'linear-gradient(to top right, transparent 46%, #ef4444 46%, #ef4444 54%, transparent 54%)',
                          }
                        : { backgroundColor: color }
                    }
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom fill color"
                  value={fill === 'none' ? '#bfdbfe' : fill}
                  onChange={(e) => pickFill(e.target.value)}
                  className="h-5 w-7 cursor-pointer rounded border border-black/15 p-0"
                />
              </div>
            </section>
          )}

          {showStrokeRow && (
            <>
              {/* Stroke width */}
              <section className="border-t pt-3">
                <p className="mb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Stroke width
                </p>
                <fieldset className="flex min-w-0 items-center gap-0.5" aria-label="Stroke width">
                  {STROKE_WIDTHS.map((w) => (
                    <Button
                      key={w}
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Stroke width ${w}`}
                      aria-pressed={strokeWidth === w}
                      onClick={() => pickWidth(w)}
                      className={cn('h-8 flex-1 rounded-lg', strokeWidth === w && 'bg-accent')}
                    >
                      <span
                        className="block w-4 rounded-full bg-current"
                        style={{ height: Math.max(1, w) }}
                      />
                    </Button>
                  ))}
                </fieldset>
              </section>

              {/* Stroke style */}
              <section className="border-t pt-3">
                <p className="mb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Stroke style
                </p>
                <fieldset className="flex min-w-0 items-center gap-0.5" aria-label="Stroke style">
                  {STROKE_STYLE_OPTIONS.map((option) => (
                    <Button
                      key={option.id}
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={option.label}
                      title={option.label}
                      aria-pressed={strokeStyle === option.id}
                      onClick={() => pickStrokeStyle(option.id)}
                      className={cn(
                        'h-8 flex-1 rounded-lg',
                        strokeStyle === option.id && 'bg-accent text-accent-foreground',
                      )}
                    >
                      <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
                        <line
                          x1={3}
                          y1={12}
                          x2={21}
                          y2={12}
                          stroke="currentColor"
                          strokeWidth={2}
                          strokeLinecap="round"
                          strokeDasharray={option.dasharray}
                        />
                      </svg>
                    </Button>
                  ))}
                </fieldset>
              </section>

              {/* Sloppiness */}
              <section className="border-t pt-3">
                <p className="mb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Sloppiness
                </p>
                <fieldset className="flex min-w-0 items-center gap-0.5" aria-label="Sloppiness">
                  {SLOPPINESS_OPTIONS.map((option) => (
                    <Button
                      key={option.id}
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={option.label}
                      title={option.label}
                      aria-pressed={sloppiness === option.id}
                      onClick={() => pickSloppiness(option.id)}
                      className={cn(
                        'h-8 flex-1 rounded-lg',
                        sloppiness === option.id && 'bg-accent text-accent-foreground',
                      )}
                    >
                      <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
                        <path
                          d={option.path}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2}
                          strokeLinecap="round"
                        />
                      </svg>
                    </Button>
                  ))}
                </fieldset>
              </section>
            </>
          )}

          {selected && (
            <>
              {/* Opacity */}
              <section className="border-t pt-3">
                <p className="mb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Opacity
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={Math.round(selected.opacity * 100)}
                    aria-label="Opacity"
                    className="min-w-0 flex-1 accent-primary"
                    onChange={(e) => applyStyle({ opacity: Number(e.target.value) / 100 })}
                  />
                  <span className="w-9 text-right text-xs tabular-nums text-muted-foreground">
                    {Math.round(selected.opacity * 100)}%
                  </span>
                </div>
              </section>

              {/* Layers */}
              <section className="border-t pt-3">
                <p className="mb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Layers
                </p>
                <div className="flex gap-0.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Bring to front"
                    title="Bring to front"
                    disabled={selectedIndex >= working.length - 1}
                    onClick={() => applyLayer('front')}
                    className="flex-1 rounded-lg"
                  >
                    <BringToFront />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Bring forward"
                    title="Bring forward"
                    disabled={selectedIndex >= working.length - 1}
                    onClick={() => applyLayer('forward')}
                    className="flex-1 rounded-lg"
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Send backward"
                    title="Send backward"
                    disabled={selectedIndex <= 0}
                    onClick={() => applyLayer('backward')}
                    className="flex-1 rounded-lg"
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Send to back"
                    title="Send to back"
                    disabled={selectedIndex <= 0}
                    onClick={() => applyLayer('back')}
                    className="flex-1 rounded-lg"
                  >
                    <SendToBack />
                  </Button>
                </div>
              </section>

              {/* Actions */}
              <section className="border-t pt-3">
                <p className="mb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Actions
                </p>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1 rounded-lg"
                    aria-label="Duplicate"
                    onClick={duplicateSelected}
                  >
                    <Copy /> Duplicate
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1 rounded-lg text-destructive hover:text-destructive"
                    aria-label="Delete selected"
                    onClick={deleteSelected}
                  >
                    <Trash2 /> Delete
                  </Button>
                </div>
              </section>
            </>
          )}

          {/* Export */}
          <section className="border-t pt-3">
            <p className="mb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Export
            </p>
            <div className="flex gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1 rounded-lg"
                onClick={exportSvg}
                aria-label="Export as SVG"
              >
                <FileCode /> SVG
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1 rounded-lg"
                onClick={exportPng}
                aria-label="Export as PNG"
              >
                <FileImage /> PNG
              </Button>
            </div>
          </section>
        </div>
        <div className="border-t px-3 py-2">
          <p className="text-[11px] leading-snug text-muted-foreground">{TOOL_HINTS[tool]}</p>
        </div>
      </div>
    </div>
  )
}
