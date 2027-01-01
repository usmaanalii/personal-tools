import { Skeleton } from '@scratch-pages/ui'
import { lineClassName, linesClassName } from './mushaf-layout'

export function MushafSkeleton({
  number,
  label = `Loading page ${number}…`,
  statusOnly = false,
}: {
  readonly number: number
  readonly label?: string
  readonly statusOnly?: boolean
}) {
  if (statusOnly)
    return (
      <span className="sr-only" role="status" lang="en" dir="ltr">
        {label}
      </span>
    )

  return (
    <div className={linesClassName} role="status" lang="en" dir="ltr">
      <span className="sr-only">{label}</span>

      {Array.from({ length: number <= 2 ? 8 : 15 }, (_, index) => (
        <div
          className={lineClassName}
          aria-hidden="true"
          // biome-ignore lint/suspicious/noArrayIndexKey: Placeholder lines have fixed positions.
          key={index}
        >
          <Skeleton className="h-[3cqi] w-full" />
        </div>
      ))}
    </div>
  )
}
