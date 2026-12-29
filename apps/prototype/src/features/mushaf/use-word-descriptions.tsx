import { useId } from 'react'
import type { MushafPageProps, WordReference } from './mushaf-page'

export function useWordDescriptions(
  knownWords: MushafPageProps['knownWords'],
  practiceWords: MushafPageProps['practiceWords'],
) {
  const knownId = useId()
  const practiceId = useId()

  function getWordProps(ref: WordReference) {
    const practice = practiceWords?.has(ref)
    const ids = [knownWords?.has(ref) && knownId, practice && practiceId]

    return {
      'aria-describedby': ids.filter(Boolean).join(' ') || undefined,
      'data-needs-practice': practice || undefined,
    }
  }

  const descriptions = (
    <>
      {knownWords?.size ? (
        <span id={knownId} hidden lang="en" dir="ltr">
          Known
        </span>
      ) : null}

      {practiceWords?.size ? (
        <span id={practiceId} hidden lang="en" dir="ltr">
          Needs practice
        </span>
      ) : null}
    </>
  )

  return { descriptions, getWordProps }
}
