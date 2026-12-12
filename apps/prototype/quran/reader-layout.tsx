import { ArabicFont } from '../src/features/quran/arabic-presentation'
import type { ReactNode } from 'react'
import { readerDocumentClassName } from './reader-styles'

export function ReaderLayout({
  children,
  navigation,
}: {
  readonly children: ReactNode
  readonly navigation?: ReactNode
}) {
  return (
    <div
      className={`${readerDocumentClassName} min-h-dvh bg-ui-surface font-ui-body text-ui-foreground has-[.reader-navigation]:pr-[env(safe-area-inset-right)] has-[.reader-navigation]:pl-[env(safe-area-inset-left)] min-[20rem]:has-[.reader-navigation]:pt-(--reader-nav-space)`}
    >
      <ArabicFont />
      {navigation}
      <main className="mx-auto max-w-3xl px-3 py-3 sm:px-8 sm:py-5">
        {children}
        <footer className="mt-4 space-y-3 text-sm leading-relaxed text-ui-muted wrap-anywhere">
          <section aria-labelledby="reader-sources">
            <h2
              id="reader-sources"
              className="mt-0 mb-1 text-base font-semibold"
            >
              Sources
            </h2>
            <p className="m-0">
              Grammar ·{' '}
              <a className="underline" href="https://corpus.quran.com/">
                Quranic Arabic Corpus v0.4
              </a>
              . Text ·{' '}
              <a className="underline" href="https://tanzil.net/">
                Tanzil
              </a>
              .{' '}
              <a
                className="underline"
                href={`${import.meta.env.BASE_URL}quran-data/NOTICE.txt`}
              >
                Data notices
              </a>
              .
            </p>
          </section>
          <a
            className="inline-flex min-h-11 items-center underline"
            href={import.meta.env.BASE_URL}
          >
            All prototypes
          </a>
        </footer>
      </main>
    </div>
  )
}
