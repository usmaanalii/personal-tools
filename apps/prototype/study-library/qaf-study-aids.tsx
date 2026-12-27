import { Fragment, type ReactNode } from 'react'
import { Icon } from '@scratch-pages/ui'
import { QafQuiz } from './qaf-quiz'
import { normalizeArabic } from '@prototype/src/features/quran/normalize-arabic'

const pair =
  /^\(([^()\n]+[·:]\s*[٠-٩0-9]+)\)\n+# (﴿[^﴾\n]+﴾)\n+---\n+\(([^()\n]+[·:]\s*[٠-٩0-9]+)\)\n+# (﴿[^﴾\n]+﴾)$/gmu

const green = 'bg-emerald-50 text-emerald-900'
const blue = 'bg-blue-50 text-blue-900'

function getWords(verse: string) {
  return Array.from(verse.matchAll(/[^\s﴿﴾]+/gu), (match) => ({
    text: match[0],
    offset: match.index,
    value: normalizeArabic(match[0]),
  }))
}

function getComparison(label: string, verse: string, other: string) {
  const words = getWords(verse)
  const opposite = getWords(other)
  const positions = new Map(opposite.map((word) => [word.value, word.offset]))
  const unique = words.filter((word) => !positions.has(word.value))
  const shared = words.flatMap(({ value, offset }) => {
    const position = positions.get(value)

    if (position === undefined) return []
    if (
      words.filter((word) => word.value === value).length > 1 ||
      opposite.filter((word) => word.value === value).length > 1
    )
      return []

    return [{ offset, position }]
  })
  const differences = words.filter(({ value, offset }) => {
    const position = positions.get(value)

    if (position === undefined) return true
    if (!shared.some((word) => word.offset === offset)) return false

    return shared.some(
      (word) => (word.offset - offset) * (word.position - position) < 0,
    )
  })

  return { label, verse, differences, unique }
}

function Excerpt({
  entry,
  tone,
}: {
  readonly entry: ReturnType<typeof getComparison>
  readonly tone: string
}) {
  const { label, verse, differences } = entry
  const last = differences.at(-1)

  return (
    <section aria-label={label} className="py-3">
      <span className={`rounded-full px-3 py-1 text-sm font-semibold ${tone}`}>
        {label}
      </span>

      <p className="mt-3 text-xl leading-loose">
        {differences.map(({ offset, text }, index) => {
          const previous = differences[index - 1]

          return (
            <Fragment key={offset}>
              {verse.slice(
                previous ? previous.offset + previous.text.length : 0,
                offset,
              )}

              <mark className={`rounded font-bold ${tone}`}>{text}</mark>
            </Fragment>
          )
        })}

        {verse.slice(last ? last.offset + last.text.length : 0)}
      </p>
    </section>
  )
}

const sequence =
  /^\(([^()\n]+: (?:التعقيب|الجمع))\)\n+## ([^\n]+)\n+\*\*(فـ?|و)\*\*\n+([^\n]+)\n+## ([^\n]+)\n+([^\n]+)$/gmu

function getSequences(text: string) {
  return Array.from(text.matchAll(sequence), (match) => {
    const [, label, start, connector, relation, finish, description] = match
    const sequential = connector !== 'و'
    const tone = sequential ? green : blue

    return {
      start: match.index,
      end: match.index + match[0].length,
      content: (
        <figure
          lang="ar"
          dir="rtl"
          className="mx-0 rounded-2xl border border-ui-border p-3"
        >
          <figcaption className="text-sm text-ui-muted">
            رسم مستعاد من نص الإجابة
          </figcaption>

          <section aria-label={label} className="space-y-3">
            <p className="mt-2 font-bold">{label}</p>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
              <div
                className={
                  'grid justify-items-center gap-2 rounded-xl px-1 py-4 text-lg font-bold ' +
                  tone
                }
              >
                <Icon name={sequential ? 'forward' : 'home'} />

                {start}
              </div>

              <div className="grid justify-items-center">
                <strong>{connector}</strong>

                <Icon name={sequential ? 'back' : 'add'} />

                <span className="text-sm">{relation}</span>
              </div>

              <div className={`rounded-xl px-1 py-5 text-lg font-bold ${tone}`}>
                {finish}
              </div>
            </div>

            <p className="text-center">{description}</p>
          </section>
        </figure>
      ),
    }
  })
}

const outcomes =
  /^\(([^()\n]+: جمع الجزاءين)\)\n+([^\n]+\+[^\n]+)\n+([^\n]+\+[^\n]+)\n+---\n+\(([^()\n]+: مقابلة الجزاء بالعمل)\)\n+([^\n]+)\n+([^\n]+)\n+([^\n]+)\n+([^\n]+)$/gmu

function flow(action: string, result: string, tone: string) {
  return (
    <li className="grid flex-1 justify-items-center gap-2 text-center">
      <span className="self-center">{action}</span>

      <span className="-rotate-90">
        <Icon name="back" />
      </span>

      <strong className={`w-full self-end rounded-lg p-2 ${tone}`}>
        {result}
      </strong>
    </li>
  )
}

function getOutcomes(text: string) {
  return Array.from(text.matchAll(outcomes), (match) => {
    const [
      ,
      combined,
      actions = '',
      results = '',
      separate,
      first = '',
      one = '',
      second = '',
      two = '',
    ] = match

    return {
      start: match.index,
      end: match.index + match[0].length,
      content: (
        <figure
          lang="ar"
          dir="rtl"
          className="mx-0 space-y-4 rounded-2xl border border-ui-border p-4"
        >
          <figcaption className="text-sm text-ui-muted">
            رسم مستعاد من نص الإجابة
          </figcaption>

          <p className="font-bold">{combined}</p>

          <ul aria-label={combined} className="list-none p-0">
            {flow(actions, results, green)}
          </ul>

          <p className="border-t border-ui-border pt-3 font-bold">{separate}</p>

          <ul aria-label={separate} className="flex list-none gap-3 p-0">
            {flow(first, one, blue)}

            {flow(second, two, blue)}
          </ul>
        </figure>
      ),
    }
  })
}

function getTimelines(text: string) {
  return Array.from(text.matchAll(/^## الفرق من الناحية الزمنية$/gmu)).flatMap(
    (match) => {
      const start = match.index + match[0].length
      const section = text.slice(start).split(/^#/mu, 1)[0] ?? ''

      const timing =
        /^- \*\*[^*\n]+:\*\* (ال[\p{L}\p{M}]+) عقب (ال[\p{L}\p{M}]+)\.\n- \*\*[^*\n]+:\*\* \1 مصاحب(?:ة)? لل([\p{L}\p{M}]+)[،.]/mu.exec(
          section,
        )

      if (!timing) return []

      const [, action, initial, stem] = timing
      const ongoing = 'ال' + stem
      const title = 'تصوير تقريبي بحسب هذه الإجابة'

      return [
        {
          start,
          end: start,
          content: (
            <figure
              lang="ar"
              dir="rtl"
              aria-label={title}
              className="mx-0 space-y-4 rounded-2xl border border-ui-border p-4"
            >
              <figcaption className="text-sm text-ui-muted">{title}</figcaption>

              <div className="flex items-center gap-2">
                <strong className={`rounded-lg p-2 ${green}`}>{initial}</strong>

                <Icon name="back" />

                <span className={`flex-1 rounded-lg p-2 text-center ${green}`}>
                  ثم {action}
                </span>
              </div>

              <div className={`rounded-lg p-2 text-center ${blue}`}>
                <strong>{ongoing}</strong>

                <p className="mx-auto mt-2 w-fit rounded-md border border-current px-3 py-1">
                  {action} أثناء {ongoing === 'السكن' ? 'الإقامة' : ongoing}
                </p>
              </div>
            </figure>
          ),
        },
      ]
    },
  )
}

function getQuizzes(
  text: string,
  entries: readonly ReturnType<typeof getComparison>[],
) {
  const labels = entries.map((entry) => entry.label)

  const candidates = entries
    .flatMap(({ label, unique }) =>
      unique.map(({ text, offset, value }) => ({
        word: text,
        answer: label,
        offset,
        value,
      })),
    )
    .sort((a, b) => a.offset - b.offset)
  const unique = [
    ...new Map(candidates.map((item) => [item.value, item])).values(),
  ]

  return Array.from(
    text.matchAll(
      /^## اختبر نفسك\n+\(\/ ([٠-٩0-9]+)\)\n+\[إعادة الاختبار\]$/gmu,
    ),
    (match) => {
      const count = Number(
        match[1]?.replace(/[٠-٩]/gu, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))),
      )
      const questions = unique.slice(0, count)

      return {
        start: match.index,
        end: match.index + match[0].length,
        content:
          questions.length && new Set(labels).size === 2 ? (
            <QafQuiz
              key={text}
              questions={questions.map(({ word, answer }) => ({
                prompt: word,
                answer,
                choices: labels,
              }))}
            />
          ) : (
            <p lang="ar" dir="rtl">
              تعذّر استعادة أسئلة الاختبار الأصلي.
            </p>
          ),
      }
    },
  )
}

export function renderStudyAids(
  text: string,
  markdown: (source: string) => ReactNode,
) {
  const comparisons = Array.from(text.matchAll(pair), (match) => {
    const [, left = '', a = '', right = '', b = ''] = match
    const first = getComparison(left, a, b)
    const second = getComparison(right, b, a)

    return {
      entries: [first, second],
      start: match.index,
      end: match.index + match[0].length,
      content: (
        <figure
          lang="ar"
          dir="rtl"
          className="mx-0 divide-y divide-ui-border rounded-2xl border border-ui-border px-4"
        >
          <figcaption className="py-2 text-sm text-ui-muted">
            مقارنة آلية من نص الإجابة
          </figcaption>

          <Excerpt entry={first} tone={green} />

          <Excerpt entry={second} tone={blue} />
        </figure>
      ),
    }
  })
  const quizzes = getQuizzes(
    text,
    comparisons.length === 1 ? (comparisons[0]?.entries ?? []) : [],
  )
  const aids = [
    ...comparisons,
    ...getSequences(text),
    ...getOutcomes(text),
    ...getTimelines(text),
    ...quizzes,
  ].sort((a, b) => a.start - b.start)

  return (
    <>
      {aids.map(({ start, content }, index) => (
        <Fragment key={start}>
          {markdown(text.slice(aids[index - 1]?.end ?? 0, start))}

          {content}
        </Fragment>
      ))}

      {markdown(text.slice(aids.at(-1)?.end ?? 0))}
    </>
  )
}
