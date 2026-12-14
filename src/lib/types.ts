/** A single note: either markdown text or a drawing board. */
export interface Note {
  id: string
  title: string
  kind: NoteKind
  content: string
  /** Present when kind === 'drawing'. */
  drawing?: DrawingData
  tags: string[]
  pinned: boolean
  createdAt: number
  updatedAt: number
}

export type NoteKind = 'markdown' | 'drawing'

/** A point-in-time copy of a note, kept for history / restore. */
export interface NoteSnapshot {
  id: string
  noteId: string
  title: string
  kind: NoteKind
  content: string
  drawing?: DrawingData
  tags: string[]
  savedAt: number
}

export type ThemeSetting = 'light' | 'dark' | 'system'

export interface Settings {
  theme: ThemeSetting
}

/** Shape of the JSON backup file used for import/export. */
export interface BackupFile {
  app: 'typery'
  version: 1
  exportedAt: string
  notes: Note[]
}

export const BACKUP_APP = 'typery' as const
export const BACKUP_VERSION = 1 as const

// ---------------------------------------------------------------------------
// Drawing board
// ---------------------------------------------------------------------------

export interface Pt {
  x: number
  y: number
}

export type StrokeStyle = 'solid' | 'dashed' | 'dotted'
export type Sloppiness = 'architect' | 'artist' | 'curved'

export interface DrawingData {
  elements: DrawElement[]
}

interface DrawElementBase {
  id: string
  opacity: number
}

export interface RectElement extends DrawElementBase {
  type: 'rect'
  x: number
  y: number
  w: number
  h: number
  fill: string
  stroke: string
  strokeWidth: number
  strokeStyle?: StrokeStyle
  sloppiness?: Sloppiness
}

export interface EllipseElement extends DrawElementBase {
  type: 'ellipse'
  x: number
  y: number
  w: number
  h: number
  fill: string
  stroke: string
  strokeWidth: number
  strokeStyle?: StrokeStyle
  sloppiness?: Sloppiness
}

export interface DiamondElement extends DrawElementBase {
  type: 'diamond'
  x: number
  y: number
  w: number
  h: number
  fill: string
  stroke: string
  strokeWidth: number
  strokeStyle?: StrokeStyle
  sloppiness?: Sloppiness
}

export interface LineElement extends DrawElementBase {
  type: 'line' | 'arrow'
  points: Pt[]
  stroke: string
  strokeWidth: number
  strokeStyle?: StrokeStyle
  sloppiness?: Sloppiness
}

export interface FreehandElement extends DrawElementBase {
  type: 'freehand'
  points: Pt[]
  stroke: string
  strokeWidth: number
  strokeStyle?: StrokeStyle
  sloppiness?: Sloppiness
}

export interface TextElement extends DrawElementBase {
  type: 'text'
  x: number
  y: number
  text: string
  fontSize: number
  fill: string
}

export interface TableElement extends DrawElementBase {
  type: 'table'
  x: number
  y: number
  rows: string[][]
  colW: number
  rowH: number
  fill: string
  stroke: string
  strokeWidth: number
  strokeStyle?: StrokeStyle
  sloppiness?: Sloppiness
}

export type DrawElement =
  | RectElement
  | EllipseElement
  | DiamondElement
  | LineElement
  | FreehandElement
  | TextElement
  | TableElement

/** Element types that render as a box with x/y/w/h. */
export type BoxElement = RectElement | EllipseElement | DiamondElement | TableElement
