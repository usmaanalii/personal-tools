import type { ReactNode } from 'react'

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
        className="mt-3 border-t border-ui-border"
      >
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">
          Related entries ({children.length})
        </summary>

        {children}
      </details>
    </>
  )
}
