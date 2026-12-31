import { Icon } from '@scratch-pages/ui'
import { type ReactNode, useEffect, useRef } from 'react'

export function useRetryFocus(ready: boolean) {
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const target = button.current
    const active = document.activeElement

    if (!ready || !target || (active !== document.body && active !== target))
      return

    target.focus({ preventScroll: true })
    target.form?.scrollIntoView({ block: 'start' })
  }, [ready])

  return button
}

export const editorClass =
  'mx-auto grid min-h-svh w-full max-w-xl content-start gap-3 bg-ui-background py-3 [&_label]:text-ui-primary'
export const fieldClass =
  'w-full rounded-none! border-0! border-b! border-ui-border! bg-transparent px-0! py-2 font-ui-body text-base shadow-none! focus-visible:outline-2 focus-visible:outline-ui-primary'

export function EditorSection({
  label,
  action,
  children,
}: {
  readonly label: string
  readonly action?: boolean
  readonly children: ReactNode
}) {
  return (
    <details className="group min-w-0 border-b border-ui-border">
      <summary
        className={`flex min-h-12 cursor-pointer list-none items-center gap-2 text-ui-primary focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ui-focus [&::-webkit-details-marker]:hidden ${action ? 'flex-row-reverse justify-end font-bold' : 'justify-between'}`}
      >
        {label}

        <span className="group-open:rotate-45">
          <Icon name="add" />
        </span>
      </summary>

      <div className="grid gap-3 pb-4">{children}</div>
    </details>
  )
}

export function getEditorText(
  fields: FormData,
  name: string,
  original?: string | null,
) {
  const value = String(fields.get(name) ?? '')

  return value === original ? original : value.trim()
}

export function focusEditorField(form: HTMLFormElement, name: string) {
  const field = form.elements.namedItem(name)

  if (!(field instanceof HTMLElement)) return

  const section = field.closest('details')

  if (section) section.open = true

  field.focus()
}
