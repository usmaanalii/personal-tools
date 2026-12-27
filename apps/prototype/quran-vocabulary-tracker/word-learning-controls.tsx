import { AccountLink } from '@scratch-pages/ui'
import { getSignInHref } from '../src/app/account-location'
import type { WordReference } from '../src/features/mushaf/mushaf-page'
import { LearningActions } from './learning-actions'
import { vocabularyReaderPath } from './paths'
import { ReaderAlert } from './reader-alert'
import type { ReaderSearch } from './reader-search'
import type { useVocabularyLearning } from './use-vocabulary-learning'

type Learning = ReturnType<typeof useVocabularyLearning>

export function WordLearningControls({
  learning,
  guest,
  enabled,
  word,
  location,
}: {
  readonly learning: Learning
  readonly guest: boolean
  readonly enabled: boolean
  readonly word: WordReference
  readonly location: ReaderSearch
}) {
  if (enabled && (guest || learning.expiredAction)) {
    return (
      <LearningSignIn
        location={location}
        word={word}
        expiredAction={learning.expiredAction}
      />
    )
  }

  if (!learning.action) return null

  return (
    <LearningActions
      action={learning.action}
      canUndo={learning.canUndo}
      pending={learning.pending}
      retryAction={learning.retryAction}
      onAction={(action) => void learning.saveWordLearningAction(action)}
    />
  )
}

function LearningSignIn({
  location,
  word,
  expiredAction,
}: {
  readonly location: ReaderSearch
  readonly word: WordReference
  readonly expiredAction: Learning['expiredAction']
}) {
  const { page, layout, ayah, origin } = location
  const search = new URLSearchParams({
    page: String(page),
    view: 'word',
    word,
  })
  if (layout) search.set('layout', layout)
  if (ayah) search.set('ayah', ayah)
  if (origin) search.set('origin', String(origin))

  const returnUrl = new URL(
    `${vocabularyReaderPath}?${search}`,
    window.location.origin,
  )

  if (!expiredAction) {
    return (
      <AccountLink href={getSignInHref(returnUrl)}>
        Sign in to track words
      </AccountLink>
    )
  }

  const signIn = new URL(getSignInHref(returnUrl), window.location.origin)
  signIn.searchParams.set('reason', 'expired')

  return (
    <div className="grid justify-items-start gap-2">
      <ReaderAlert>
        Your session expired.{' '}
        {expiredAction === 'learn'
          ? 'This word is still unmarked.'
          : 'This change was not saved.'}
      </ReaderAlert>

      <AccountLink href={signIn.pathname + signIn.search}>
        Sign in again
      </AccountLink>
    </div>
  )
}
