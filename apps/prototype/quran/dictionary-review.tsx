import { useState } from 'react'
import * as z from 'zod'
import { Button } from '@scratch-pages/ui'
import { dictionaryLookups } from '@scratch-pages/api-contracts/dictionary-lookups'
import {
  MufradatEntryIdSchema,
  MufradatRequestSchema,
} from '@scratch-pages/api-contracts/quran-mufradat'
import {
  occurrenceKey,
  type QuranWord,
} from '@scratch-pages/api-contracts/quran-reading'
import { LaneEntryIdSchema } from '@scratch-pages/api-contracts/quran-lane'

const storageKey = 'quran.mufradat.review.v1'
const flagsSchema = z.array(
  z.object({
    dictionary: z.enum(['mufradat', 'lane', 'hans-wehr']).default('mufradat'),
    position: z.string().regex(/^\d+:\d+:\d+$/),
    arabic: z.string(),
    lookups: z.array(MufradatRequestSchema),
    articles: z.array(
      z.union([MufradatEntryIdSchema, LaneEntryIdSchema, z.int().positive()]),
    ),
    status: z.string(),
    note: z.string(),
  }),
)

function readFlags() {
  return flagsSchema.parse(JSON.parse(localStorage.getItem(storageKey) ?? '[]'))
}

export function DictionaryReview({
  word,
  dictionary,
  articles,
  status,
}: {
  readonly word: QuranWord
  readonly dictionary: z.infer<typeof flagsSchema>[number]['dictionary']
  readonly articles: readonly (string | number)[]
  readonly status: string
}) {
  const position = occurrenceKey(word)
  const [flags, setFlags] = useState(() => {
    try {
      return readFlags()
    } catch {
      return null
    }
  })

  function matchesSelection(flag: z.infer<typeof flagsSchema>[number]) {
    return flag.position === position && flag.dictionary === dictionary
  }

  const current = flags?.find(matchesSelection)
  const [note, setNote] = useState(current?.note ?? '')
  const [message, setMessage] = useState('')

  if (!flags)
    return (
      <p className="text-sm text-ui-muted">
        Review flags are unavailable in this browser.
      </p>
    )

  function changeFlag(action: 'save' | 'remove') {
    const flag = {
      dictionary,
      position,
      arabic: word.arabic,
      lookups: dictionaryLookups(word.grammar),
      articles: [...articles],
      status,
      note: note.trim(),
    }

    try {
      const others = readFlags().filter((item) => !matchesSelection(item))
      const next = action === 'remove' ? others : [...others, flag]

      localStorage.setItem(storageKey, JSON.stringify(next))
      setFlags(next)
    } catch {
      setMessage('Could not save changes in this browser.')

      return
    }

    setNote(action === 'remove' ? '' : flag.note)
    setMessage(
      action === 'remove' ? 'Flag removed.' : 'Flag saved in this browser.',
    )
  }

  return (
    <details className="mt-3 border-t border-ui-border text-sm">
      <summary className="min-h-11 cursor-pointer py-3 font-medium">
        {current ? 'Flagged for review' : 'Flag for review'}
      </summary>

      <p className="text-ui-muted">
        Saved only in this browser. Download your flags to share them.
      </p>

      <label className="my-2 block">
        Review note
        <textarea
          className="mt-1 block box-border w-full rounded border border-ui-border p-2 text-base"
          dir="auto"
          value={note}
          rows={3}
          onChange={(event) => {
            setNote(event.target.value)
            setMessage('')
          }}
        />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => changeFlag('save')}>
          {current ? 'Update flag' : 'Save flag'}
        </Button>

        {current && (
          <Button variant="ghost" onClick={() => changeFlag('remove')}>
            Remove flag
          </Button>
        )}

        {flags.length > 0 && (
          <a
            className="inline-flex min-h-11 items-center underline"
            download="dictionary-flags.json"
            href={
              'data:application/json;charset=utf-8,' +
              encodeURIComponent(JSON.stringify(flags, null, 2))
            }
          >
            Download flags ({flags.length})
          </a>
        )}
      </div>

      <p aria-live="polite">{message}</p>
    </details>
  )
}
