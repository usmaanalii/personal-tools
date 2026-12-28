import { useRef, useEffect } from 'react'

const names = new Map([
  ['َ', 'Fathah'],
  ['ِ', 'Kasrah'],
  ['ُ', 'Dammah'],
  ['ْ', 'Sukun'],
  ['ّ', 'Shaddah'],
  ['ً', 'Fathatan'],
  ['ٌ', 'Dammatan'],
  ['ٍ', 'Kasratan'],
  ['ٰ', 'Dagger alif'],
  ['ٓ', 'Madd'],
  ['ۡ', 'Sukun'],
])
const letters = new Intl.Segmenter('ar', { granularity: 'grapheme' })

function getMarks(text: string) {
  return Array.from(letters.segment(text)).flatMap(({ segment }, index) => {
    const [letter, ...marks] = Array.from(segment)

    return marks.flatMap((mark) => {
      const name = names.get(mark)

      if (!name) return []

      return [
        {
          label: `${name} · letter ${index + 1}`,
          glyph: `${letter}${mark}`,
          name,
        },
      ]
    })
  })
}

export function WordMarks({
  text,
  choose,
  cancel,
}: {
  readonly text: string
  readonly choose: (label: string) => void
  readonly cancel: () => void
}) {
  const first = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    first.current?.focus()
  }, [])

  return (
    <fieldset
      className="col-span-2 m-0 min-w-0 rounded-xl border border-green-900/30 bg-white p-3"
      onKeyDown={(event) => {
        if (event.key === 'Escape') cancel()
      }}
    >
      <legend className="px-2 text-sm">Mark a missed mistake</legend>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          ref={first}
          className="flex items-center gap-2 border-0 bg-green-900 px-3 text-white"
          onClick={() => choose('Whole word')}
        >
          <span lang="ar" dir="rtl" className="font-serif text-2xl">
            {text}
          </span>
          Whole word
        </button>

        <button
          type="button"
          className="border-0 bg-transparent px-2 text-green-950 underline"
          onClick={cancel}
        >
          Cancel
        </button>
      </div>

      <div dir="rtl" className="mt-3 flex flex-wrap gap-2">
        {getMarks(text).map(({ label, glyph, name }) => (
          <button
            key={label}
            type="button"
            aria-label={`${glyph} ${label}`}
            className="grid min-w-16 gap-1 border border-green-900/20 bg-[#fcfaf4] px-2 py-2 text-green-950 hover:bg-green-100"
            onClick={() => choose(label)}
          >
            <span lang="ar" className="font-serif text-3xl leading-relaxed">
              {glyph}
            </span>{' '}
            <span dir="ltr" className="text-xs">
              {name}
            </span>
          </button>
        ))}
      </div>
    </fieldset>
  )
}
