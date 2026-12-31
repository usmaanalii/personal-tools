import type { Session } from '@scratch-pages/auth'
import { AccountToolbar, Icon } from '@scratch-pages/ui'
import { PrototypeTitleRow } from '../src/app/prototype-layout'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import { ReaderAccount, type ReaderAuth } from '../src/app/reader-account'
import { ReadingSettings } from './reading-settings'
import header from './header.webp'

export function Profile({
  session,
  auth,
  returnHref,
  returnLabel,
}: {
  readonly session: Extract<Session, { status: 'authenticated' }>
  readonly auth: ReaderAuth
  readonly returnHref: string
  readonly returnLabel: string
}) {
  return (
    <main
      className={`${prototypeShellClassName} @container min-h-dvh bg-white font-ui-body text-ui-foreground leading-normal wrap-anywhere [--font-serif:'Times_New_Roman',serif] [--theme-foreground:#063735] [--theme-muted:#254441] [--theme-primary:#00594d] [--theme-primary-hover:#004039] [--theme-focus:#00594d] [--theme-border:#70938b] [--theme-surface:white] [--theme-background:#edf9f4] [--theme-error:#af1421] [--theme-radius-control:6px]`}
    >
      <header className="border-0 border-b-2 border-solid border-[#edbd54] bg-[#003b39] text-white [--theme-focus:#ffda82]">
        <div
          className="mx-auto flex min-h-30 max-w-5xl flex-col justify-center bg-size-[24rem_auto] bg-top-left bg-no-repeat py-4 pr-3 pl-24 @max-[19rem]:bg-none! @max-[19rem]:pl-3 @max-[19rem]:[&>div]:flex-wrap sm:pr-6"
          style={{ backgroundImage: `url(${header})` }}
        >
          <PrototypeTitleRow
            links={<AccountToolbar homeHref={import.meta.env.BASE_URL} />}
          >
            <h1 className="m-0 font-serif text-4xl @max-[19rem]:text-2xl">
              Profile
            </h1>
          </PrototypeTitleRow>

          <p className="m-0 text-white/95">{session.identity.label}</p>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl grid-cols-1 pb-8 sm:px-6 sm:pt-6 lg:grid-cols-[1.25fr_1fr] lg:grid-rows-[auto_1fr] lg:gap-x-6">
        {auth.reading && (
          <ReadingSettings
            accountId={session.identity.id}
            reading={auth.reading}
          />
        )}

        <div className="px-4 sm:px-6 lg:col-start-2 lg:rounded-b-lg lg:border lg:border-t-0 lg:border-solid lg:border-[#ceded9] lg:pb-6">
          <a
            className="flex min-h-16 items-center gap-3 font-medium text-ui-foreground no-underline hover:underline focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ui-focus"
            href={returnHref}
          >
            <Icon name="back" />

            {returnLabel}
          </a>

          <ReaderAccount auth={auth} session={session} presentation="profile" />
        </div>
      </div>
    </main>
  )
}
