import type { ReactNode } from 'react'

export const disclosureStyle =
  'box-border min-h-11 cursor-pointer border-t border-ui-border py-3 text-sm font-semibold text-ui-primary'

export function RelatedEntries({
  children,
  rootOnly,
  expanded,
  onToggle,
}: {
  readonly children: readonly ReactNode[]
  readonly rootOnly: boolean
  readonly expanded?: boolean
  readonly onToggle?: (open: boolean) => void
}) {
  if (!children.length) return null

  return (
    <>
      {rootOnly && (
        <p className="text-sm text-ui-muted">
          No direct match. These entries share the root.
        </p>
      )}

      <details
        open={expanded}
        onToggle={(event) => onToggle?.(event.currentTarget.open)}
      >
        <summary className={disclosureStyle}>
          Related entries ({children.length})
        </summary>

        {children}
      </details>
    </>
  )
}
