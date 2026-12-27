import { vocabularyTypeClassName } from './vocabulary-type'
import { AccountToolbar } from '@scratch-pages/ui'
import { PrototypePageMenu } from '../src/app/prototype-layout'
import type { Session } from '@scratch-pages/auth'
import { type ReactNode, useState } from 'react'
import { ReaderAccount, type ReaderAuth } from '../src/app/reader-account'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import { StudyHeader } from './study-navigation'

export function VocabularySignIn({
  title,
  auth,
  session,
  returnHref,
  returnLabel,
  context,
}: {
  readonly title: string
  readonly auth: ReaderAuth | undefined
  readonly session: Session | undefined
  readonly returnHref: string
  readonly returnLabel: string
  readonly context?: ReactNode
}) {
  const [emailConfirmed, setEmailConfirmed] = useState(false)

  return (
    <div
      className={`${prototypeShellClassName} ${vocabularyTypeClassName} min-h-dvh bg-[#f8faf5] text-[#152821]`}
    >
      <StudyHeader>
        <PrototypePageMenu>
          <AccountToolbar homeHref={import.meta.env.BASE_URL} />
        </PrototypePageMenu>
      </StudyHeader>

      <main className="mx-auto grid max-w-md gap-3 px-5 py-4">
        <a
          className="inline-flex min-h-11 items-center text-sm text-inherit no-underline hover:underline focus-visible:outline-3 focus-visible:outline-ui-focus"
          href={returnHref}
        >
          {returnLabel}
        </a>

        {!emailConfirmed && (
          <>
            <h1 className="m-0 text-2xl font-semibold">{title}</h1>

            {context && (
              <p className="m-0">
                After signing in, you’ll return to the word you were reading.
              </p>
            )}

            {context}
          </>
        )}

        {!session && <p role="status">Loading sign-in…</p>}

        {session && auth && (
          <ReaderAccount
            auth={auth}
            session={session}
            presentation="sign-in"
            emailConfirmed={emailConfirmed}
            emailConfirmation={{ context, onChange: setEmailConfirmed }}
          />
        )}

        {session && !auth && (
          <p role="status">Sign-in is currently unavailable.</p>
        )}
      </main>
    </div>
  )
}
