import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  Button,
  DialogRoot,
  DialogContent,
  DialogTrigger,
  DialogClose,
  DialogTitle,
  IconButton,
} from '@scratch-pages/ui'

export const WordTools = createContext<{
  readonly flag: HTMLElement | null
  readonly sources: HTMLElement | null
} | null>(null)

export const SourceDialog = createContext<{
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
} | null>(null)

export function FlagControl({ children }: { readonly children: ReactNode }) {
  const tools = useContext(WordTools)

  return tools?.flag ? createPortal(children, tools.flag) : children
}

export function WordAttribution() {
  return (
    <div
      role="note"
      aria-label="Word sources"
      className="mt-6 border-t border-ui-border pt-3 text-sm text-ui-muted"
    >
      English word data · Quran Foundation
    </div>
  )
}

export function DictionarySources({
  label,
  children,
  expanded = false,
}: {
  readonly label:
    | 'Source notes'
    | 'Source and scan'
    | 'Source pages'
    | 'About Mufradāt'
  readonly expanded?: boolean
  readonly children: ReactNode
}) {
  const tools = useContext(WordTools)
  const dialog = useContext(SourceDialog)

  if (
    !tools?.sources &&
    (label === 'Source pages' || label === 'About Mufradāt')
  )
    return null

  if (!tools?.sources || expanded) {
    return (
      <details open={expanded}>
        <summary>{label}</summary>

        {children}
      </details>
    )
  }

  return createPortal(
    <DialogRoot {...dialog}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          icon="read"
          className="px-0! text-sm text-ui-primary"
        >
          {label}
        </Button>
      </DialogTrigger>

      <DialogContent
        aria-describedby={undefined}
        className="p-5 text-sm leading-relaxed wrap-anywhere"
      >
        <header className="flex items-center justify-between">
          <DialogTitle className="m-0 text-xl">{label}</DialogTitle>

          <DialogClose asChild>
            <IconButton icon="close" label="Close sources" />
          </DialogClose>
        </header>

        {children}

        <WordAttribution />
      </DialogContent>
    </DialogRoot>,
    tools.sources,
  )
}
