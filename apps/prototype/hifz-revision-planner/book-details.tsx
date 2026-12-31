import {
  createContext,
  useContext,
  useState,
  type ComponentProps,
  type SyntheticEvent,
} from 'react'

export const BookSession = createContext('')

function preference(key: string) {
  try {
    const value = sessionStorage.getItem(key)
    return value === null ? undefined : value === 'open'
  } catch {
    return undefined
  }
}

export function useBookSection(section: string, initial = false) {
  const key = `hifz:${useContext(BookSession)}:${section}`
  const [choice, setChoice] = useState(() => preference(key))
  const open = choice ?? initial
  function onToggle(event: SyntheticEvent<HTMLDetailsElement>) {
    const next = event.currentTarget.open
    // Native details also fire toggle on mount and when the default changes.
    if (next === open) return
    setChoice(next)
    try {
      sessionStorage.setItem(key, next ? 'open' : 'closed')
    } catch {
      // The current book still works with storage disabled.
    }
  }
  return { open, onToggle }
}

export function BookDetails({
  section,
  open,
  ...props
}: ComponentProps<'details'> & { readonly section: string }) {
  const state = useBookSection(section, open)
  return <details {...props} {...state} />
}
