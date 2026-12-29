import { useState } from 'react'
import { Button } from '@scratch-pages/ui'
import { HansWehrEntries } from './hans-wehr-entries'
import { DictionaryReview } from './dictionary-review'
import {
  useAccountToken,
  usePrototypeSession,
} from '../src/app/prototype-layout'
import { getHansWehrEntries, getPrivateEntries } from './hans-wehr-data'
import { dictionaryLookups } from '@scratch-pages/api-contracts/dictionary-lookups'
import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'

// Arabic Almanac reads raw Buckwalter letters from the fragment, including $ and *.
const buckwalter: Readonly<Record<string, string>> = {
  ا: 'A',
  ب: 'b',
  ت: 't',
  ث: 'v',
  ج: 'j',
  ح: 'H',
  خ: 'x',
  د: 'd',
  ذ: '*',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: '$',
  ص: 'S',
  ض: 'D',
  ط: 'T',
  ظ: 'Z',
  ع: 'E',
  غ: 'g',
  ف: 'f',
  ق: 'q',
  ك: 'k',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ه: 'h',
  و: 'w',
  ي: 'y',
}

export function WordHansWehr({ word }: { readonly word: QuranWord }) {
  const { grammar } = word
  const session = usePrototypeSession()
  const token = useAccountToken()

  if (grammar?.status === 'temporarily_unavailable')
    return (
      <p role="status">
        Analysis temporarily unavailable. Open Grammar to retry.
      </p>
    )

  if (grammar?.status !== 'available')
    return (
      <>
        <p role="status">Verified morphology is unavailable for this word.</p>

        <DictionaryReview
          word={word}
          dictionary="hans-wehr"
          articles={[]}
          status="unknown"
        />
      </>
    )

  const lookups = dictionaryLookups(grammar)

  const local =
    import.meta.env.DEV && import.meta.env.VITE_HANS_WEHR === 'local'
  const roots = new Set(lookups.flatMap(({ root }) => root ?? []))

  const account =
    session?.status === 'authenticated' && token && !local
      ? session.identity.id
      : undefined
  const scanReview = (
    <DictionaryReview
      word={word}
      dictionary="hans-wehr"
      articles={[]}
      status={roots.size ? 'scan' : 'missing'}
    />
  )

  const scan = <PageScan roots={roots} />

  return (
    <section
      aria-label="Hans Wehr dictionary"
      className="mb-5 text-base leading-relaxed wrap-anywhere"
    >
      {local && (
        <HansWehrEntries
          word={word}
          scan={scan}
          scanReview={scanReview}
          lookups={lookups}
          read={getHansWehrEntries}
        />
      )}

      {account && token && (
        <HansWehrEntries
          key={account}
          word={word}
          scan={scan}
          scanReview={scanReview}
          lookups={lookups}
          read={async (lookup, signal) =>
            getPrivateEntries(lookup, signal, await token(account))
          }
        />
      )}

      {!local && !account && (
        <>
          {scan}

          {scanReview}
        </>
      )}
    </section>
  )
}

function PageScan({ roots }: { readonly roots: ReadonlySet<string> }) {
  return (
    <>
      <h3 className="mb-0 text-base font-semibold">
        A Dictionary of Modern Written Arabic
      </h3>

      {roots.size > 0 && (
        <>
          <p className="text-sm text-ui-muted">
            Page scan · 4th edition · Arabic Almanac
          </p>

          <p>
            Arabic Almanac opens near the root. Check the pages on either side.
            Modern usage can differ from the meaning in this aayah.
          </p>

          {[...roots].map((root) => (
            <RootLookup key={root} root={root} />
          ))}
        </>
      )}

      {!roots.size && <p role="status">No root assigned by the corpus.</p>}
    </>
  )
}

function RootLookup({ root }: { readonly root: string }) {
  const [expanded, setExpanded] = useState(false)
  const letters = [...root].map((letter) => buckwalter[letter])

  if (letters.includes(undefined))
    return <p role="status">Arabic Almanac cannot search this root.</p>

  const url = `https://ejtaal.net/aa/#bwq=${letters.join('')}`
  const label = (
    <bdi lang="ar" dir="rtl" translate="no" className="text-xl">
      {root}
    </bdi>
  )

  return (
    <div className="my-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? 'Hide' : 'Show'} {label} here
        </Button>

        <a
          className="inline-flex min-h-11 items-center gap-1 text-ui-primary underline focus-visible:outline-3 focus-visible:outline-ui-focus"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open {label} in a new tab
        </a>
      </div>

      {expanded && (
        <iframe
          className="mt-3 h-[60dvh] w-full border-0"
          title={`Hans Wehr on Arabic Almanac · ${root}`}
          referrerPolicy="no-referrer"
          sandbox="allow-scripts allow-same-origin"
          src={url}
        />
      )}
    </div>
  )
}
