import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Copy,
  Ellipsis,
  History,
  House,
  Library,
  List,
  ListFilter,
  LogOut,
  Menu,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  Star,
  Sunrise,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'

export const icons = {
  add: Plus,
  alert: CircleAlert,
  back: ArrowLeft,
  bookmark: Bookmark,
  calendar: Calendar,
  chapters: List,
  check: Check,
  close: X,
  controls: SlidersHorizontal,
  delete: Trash2,
  copy: Copy,
  edit: Pencil,
  favourite: Star,
  filter: ListFilter,
  forward: ArrowRight,
  history: History,
  home: House,
  library: Library,
  menu: Menu,
  pause: Pause,
  more: Ellipsis,
  next: ChevronRight,
  play: Play,
  previous: ChevronLeft,
  read: BookOpen,
  reset: RotateCcw,
  retry: RefreshCw,
  search: Search,
  settings: Settings,
  signOut: LogOut,
  sunrise: Sunrise,
  undo: Undo2,
}

export type IconName = keyof typeof icons

export function Icon({
  name,
  filled = false,
}: {
  readonly name: IconName
  readonly filled?: boolean
}) {
  const Glyph = icons[name]
  const solid = filled && (name === 'bookmark' || name === 'favourite')

  return (
    <Glyph
      aria-hidden="true"
      size={20}
      fill={solid ? 'currentColor' : 'none'}
      className="shrink-0"
    />
  )
}
