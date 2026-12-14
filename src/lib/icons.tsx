/** Central icon set: every Lucide-style export maps to a HugeIcons (free) glyph. */
import { HugeiconsIcon, type HugeiconsIconProps } from '@hugeicons/react'
import type { IconSvgElement } from '@hugeicons/react'
import {
  Alert01Icon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  BringToFrontIcon,
  BrushIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  Camera01Icon,
  Cancel01Icon,
  CheckIcon as HugeCheckIcon,
  CircleIcon as HugeCircleIcon,
  ClipboardPasteIcon,
  Copy01Icon,
  Database01Icon,
  Delete02Icon,
  DiamondIcon,
  Download01Icon,
  File01Icon,
  FileAddIcon,
  FileArchiveIcon,
  FileCodeIcon,
  FileDownloadIcon,
  FileImageIcon,
  FileTextIcon,
  FileUploadIcon,
  FlameIcon,
  HandIcon,
  HardDriveIcon,
  HistoryIcon,
  Home01Icon,
  ImageAdd01Icon,
  KanbanIcon,
  LayoutGridIcon,
  ListViewIcon,
  Maximize01Icon,
  Menu01Icon,
  MinusSignIcon,
  MonitorIcon,
  Moon01Icon,
  MousePointer01Icon,
  PauseIcon,
  PencilEdit02Icon,
  PinIcon,
  PinOffIcon,
  PlayIcon,
  PlusSignIcon,
  Redo02Icon,
  RotateCcwIcon,
  Search01Icon,
  SendToBackIcon,
  Settings01Icon,
  SidebarRightIcon,
  SmilePlusIcon,
  SquareIcon,
  StarIcon,
  StarOffIcon,
  Sun01Icon,
  Table01Icon,
  TableIcon,
  Target01Icon,
  TextIcon,
  Timer01Icon,
  Undo02Icon,
  Upload01Icon,
  WorkflowSquare02Icon,
  CodeIcon,
  GlobeIcon,
  BracesIcon,
  TerminalIcon,
  DragDropVerticalIcon,
  ShieldCheckIcon,
  InformationCircleIcon,
  Analytics01Icon,
  Link01Icon,
  SidebarLeftIcon,
} from '@hugeicons/core-free-icons'

export interface IconProps extends Omit<HugeiconsIconProps, 'icon'> {}

function makeIcon(icon: IconSvgElement) {
  // biome-ignore lint/correctness/noComponentHookFactories: intentional icon factory, called once per export at module scope
  return function Icon({ size = 24, strokeWidth = 1.8, ...props }: IconProps) {
    return <HugeiconsIcon icon={icon} size={size} strokeWidth={strokeWidth} {...props} />
  }
}

export const ArrowDown = makeIcon(ArrowDown01Icon)
export const ArrowRight = makeIcon(ArrowRight01Icon)
export const ArrowUp = makeIcon(ArrowUp01Icon)
export const BringToFront = makeIcon(BringToFrontIcon)
export const CalendarClock = makeIcon(CalendarClockIcon)
export const CalendarDays = makeIcon(CalendarDaysIcon)
export const Camera = makeIcon(Camera01Icon)
export const Check = makeIcon(HugeCheckIcon)
export const CheckIcon = makeIcon(HugeCheckIcon)
export const ChevronDown = makeIcon(ArrowDown01Icon)
export const ChevronLeft = makeIcon(ArrowLeft01Icon)
export const ChevronRight = makeIcon(ArrowRight01Icon)
export const ChevronRightIcon = makeIcon(ArrowRight01Icon)
export const Circle = makeIcon(HugeCircleIcon)
export const CircleIcon = makeIcon(HugeCircleIcon)
export const ClipboardPaste = makeIcon(ClipboardPasteIcon)
export const Columns3 = makeIcon(KanbanIcon)
export const Copy = makeIcon(Copy01Icon)
export const Database = makeIcon(Database01Icon)
export const Diamond = makeIcon(DiamondIcon)
export const Download = makeIcon(Download01Icon)
export const FileArchive = makeIcon(FileArchiveIcon)
export const FileCode = makeIcon(FileCodeIcon)
export const FileDown = makeIcon(FileDownloadIcon)
export const FileImage = makeIcon(FileImageIcon)
export const FileJson = makeIcon(File01Icon)
export const FilePlus2 = makeIcon(FileAddIcon)
export const FileText = makeIcon(FileTextIcon)
export const FileUp = makeIcon(FileUploadIcon)
export const Flame = makeIcon(FlameIcon)
export const Hand = makeIcon(HandIcon)
export const HardDrive = makeIcon(HardDriveIcon)
export const History = makeIcon(HistoryIcon)
export const Home = makeIcon(Home01Icon)
export const ImagePlus = makeIcon(ImageAdd01Icon)
export const LayoutGrid = makeIcon(LayoutGridIcon)
export const List = makeIcon(ListViewIcon)
export const Maximize2 = makeIcon(Maximize01Icon)
export const Menu = makeIcon(Menu01Icon)
export const Minus = makeIcon(MinusSignIcon)
export const Monitor = makeIcon(MonitorIcon)
export const Moon = makeIcon(Moon01Icon)
export const MousePointer2 = makeIcon(MousePointer01Icon)
export const PanelRight = makeIcon(SidebarRightIcon)
export const Pause = makeIcon(PauseIcon)
export const PenLine = makeIcon(PencilEdit02Icon)
export const PenTool = makeIcon(BrushIcon)
export const Pin = makeIcon(PinIcon)
export const PinOff = makeIcon(PinOffIcon)
export const Play = makeIcon(PlayIcon)
export const Plus = makeIcon(PlusSignIcon)
export const Redo2 = makeIcon(Redo02Icon)
export const RotateCcw = makeIcon(RotateCcwIcon)
export const Search = makeIcon(Search01Icon)
export const SendToBack = makeIcon(SendToBackIcon)
export const Settings = makeIcon(Settings01Icon)
export const SmilePlus = makeIcon(SmilePlusIcon)
export const Square = makeIcon(SquareIcon)
export const Star = makeIcon(StarIcon)
export const StarOff = makeIcon(StarOffIcon)
export const Sun = makeIcon(Sun01Icon)
export const Table = makeIcon(TableIcon)
export const Table2 = makeIcon(Table01Icon)
export const Target = makeIcon(Target01Icon)
export const Timer = makeIcon(Timer01Icon)
export const Trash2 = makeIcon(Delete02Icon)
export const TriangleAlert = makeIcon(Alert01Icon)
export const Type = makeIcon(TextIcon)
export const Undo2 = makeIcon(Undo02Icon)
export const Upload = makeIcon(Upload01Icon)
export const Workflow = makeIcon(WorkflowSquare02Icon)
export const X = makeIcon(Cancel01Icon)
export const XIcon = makeIcon(Cancel01Icon)

// Widget/settings additions
export const ChevronUp = makeIcon(ArrowUp01Icon)
export const Code = makeIcon(CodeIcon)
export const Globe = makeIcon(GlobeIcon)
export const Braces = makeIcon(BracesIcon)
export const Terminal = makeIcon(TerminalIcon)
export const Grip = makeIcon(DragDropVerticalIcon)
export const ShieldCheck = makeIcon(ShieldCheckIcon)
export const Info = makeIcon(InformationCircleIcon)
export const Chart = makeIcon(Analytics01Icon)
export const Link = makeIcon(Link01Icon)
export const PanelLeftClose = makeIcon(SidebarLeftIcon)
