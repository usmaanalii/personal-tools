import type { MemorizationPassage } from '@tilawa/core'
import { useState, useMemo } from 'react'
import { useReadingEdition } from '../../app/reading-settings'
import { createEditionSource } from '../mushaf/edition-source'
import { validPage } from '../mushaf/mushaf-page'
import { buildPlan } from './recall'
import { chapters, getAayahs } from './reference'

const primary =
  'rounded-xl border-0 bg-green-900 px-4 py-3 text-base font-bold text-white'
const field =
  'mt-1 min-h-11 w-full rounded-lg border border-stone-400 bg-transparent px-3 py-3 text-base disabled:opacity-100 disabled:text-green-950'

export function useSelection(disabled: boolean, allowFree = false) {
  const modes = allowFree
    ? ['Page', 'Set passage', 'Free recitation']
    : ['Page', 'Set passage']
  const [passage, setPassage] = useState<MemorizationPassage>({
    surah: 112,
    fromAyah: 1,
    toAyah: 4,
  })
  const [free, setFree] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [page, setPage] = useState<string>()
  const [end, setEnd] = useState('')
  const edition = useReadingEdition()
  const source = useMemo(() => createEditionSource(edition), [edition])
  const last = Number(end || page)
  const valid =
    page === undefined ||
    (validPage(Number(page)) &&
      validPage(last) &&
      last >= Number(page) &&
      last <= source.pageCount)
  const plan = useMemo(
    () =>
      buildPlan(
        page !== undefined && valid ? Number(page) : passage,
        edition,
        last,
      ),
    [page, valid, passage, edition, last],
  )
  const selectionMode = page === undefined ? 'Set passage' : 'Page'
  const mode = free ? 'Free recitation' : selectionMode
  const title = chapters[(plan.verses[0]?.surah ?? 1) - 1]
  const verses = getAayahs(passage.surah)
  const first = plan.words[0]
  const number = first ? plan.pageOf(first) : 1
  const selector = choosing && (
    <fieldset
      disabled={disabled}
      className="m-0 grid min-w-0 gap-5 border-0 py-5"
    >
      <div className="grid auto-cols-fr grid-flow-col rounded-lg border border-stone-300">
        {modes.map((label) => (
          <button
            type="button"
            key={label}
            aria-pressed={label === mode}
            className="border-0 bg-transparent text-sm text-inherit aria-pressed:bg-green-900 aria-pressed:text-white"
            onClick={() => {
              setEnd('')
              setFree(label === 'Free recitation')
              setPage(label === 'Page' ? String(number) : undefined)
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {page !== undefined && (
        <div className="grid grid-cols-2 gap-4">
          <label>
            Page number
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={source.pageCount}
              className={field}
              value={page}
              onChange={(event) => setPage(event.target.value)}
            />
          </label>

          <label>
            Through page
            <input
              type="number"
              inputMode="numeric"
              min={page}
              max={source.pageCount}
              placeholder={page}
              className={field}
              value={end}
              onChange={(event) => setEnd(event.target.value)}
            />
          </label>
        </div>
      )}

      {!valid && (
        <p role="alert">Enter pages from 1 to {source.pageCount} in order.</p>
      )}

      {!free && page === undefined && (
        <>
          <label>
            Surah
            <select
              className={field}
              value={passage.surah}
              onChange={(e) => {
                const surah = Number(e.target.value)

                setPassage({
                  surah,
                  fromAyah: 1,
                  toAyah: getAayahs(surah).length,
                })
              }}
            >
              {chapters.map((name, i) => (
                <option key={name} value={i + 1}>
                  {i + 1} · {name}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-4">
            <label>
              From
              <select
                className={field}
                value={passage.fromAyah}
                onChange={(e) => {
                  const fromAyah = Number(e.target.value)

                  setPassage({
                    ...passage,
                    fromAyah,
                    toAyah: Math.max(fromAyah, passage.toAyah),
                  })
                }}
              >
                {verses.map(([, a]) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>

            <label>
              To
              <select
                className={field}
                value={passage.toAyah}
                onChange={(e) =>
                  setPassage({
                    ...passage,
                    toAyah: Number(e.target.value),
                  })
                }
              >
                {verses.slice(passage.fromAyah - 1).map(([, a]) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
          </div>
        </>
      )}

      <button
        type="button"
        className={primary}
        disabled={!valid}
        onClick={() => setChoosing(false)}
      >
        Done
      </button>
    </fieldset>
  )

  return {
    choosing,
    setChoosing,
    plan,
    source,
    page,
    last,
    free,
    valid,
    title,
    selector,
  }
}
