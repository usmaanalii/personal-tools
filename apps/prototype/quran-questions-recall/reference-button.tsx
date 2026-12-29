import { Button } from '@scratch-pages/ui'
import type { ComponentProps } from 'react'
import {
  describeStudyLocation,
  formatPassage,
  type StudyPassage,
} from '@prototype/src/features/study/study-passages'

export function ReferenceButton(props: ComponentProps<'button'>) {
  return (
    <Button
      {...props}
      variant="ghost"
      size="compact"
      className="min-w-11 font-medium! text-ui-primary! underline underline-offset-4"
    />
  )
}

export function PassageLink({
  passage,
  action,
  inline,
  opening,
  openPassage,
}: {
  readonly passage: StudyPassage
  readonly action?: string
  readonly inline?: boolean
  readonly opening?: boolean
  readonly openPassage: (passage: StudyPassage) => void
}) {
  const reference = formatPassage(passage)
  const location = passage.location && describeStudyLocation(passage.location)
  const label = action ? `${action} ${reference}` : reference

  return (
    <span dir="ltr" className="inline-flex max-w-full flex-wrap items-center">
      <ReferenceButton
        aria-label={location ? `${label} · ${location}` : label}
        disabled={opening}
        onClick={() => openPassage(passage)}
      >
        <bdi>{reference}</bdi>
      </ReferenceButton>

      {!inline && location && (
        <span className="text-sm text-ui-muted">{location}</span>
      )}
    </span>
  )
}
