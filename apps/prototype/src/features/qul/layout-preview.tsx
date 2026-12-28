import { z } from 'zod'

const line = z.discriminatedUnion('line_type', [
  z.object({
    line_number: z.number(),
    line_type: z.literal('surah_name'),
    surah_number: z.number(),
  }),
  z.object({ line_number: z.number(), line_type: z.literal('basmallah') }),
  z.object({
    line_number: z.number(),
    line_type: z.literal('ayah'),
    first_word_id: z.number(),
    last_word_id: z.number(),
    is_centered: z.number(),
  }),
])

export function LayoutPreview({ record }: { readonly record: unknown }) {
  const lines = z.array(line).safeParse(record).data
  if (!lines?.length)
    return <p>Layout unavailable. Open the original record below.</p>

  const longest = Math.max(
    1,
    ...lines.map((row) =>
      row.line_type === 'ayah' ? row.last_word_id - row.first_word_id + 1 : 0,
    ),
  )

  return (
    <figure className="m-0 tabular-nums">
      <figcaption className="mb-2 text-sm text-ui-muted">
        {lines.length} lines · Tap a word count for source IDs
      </figcaption>

      <ol className="m-0 list-none divide-y divide-ui-border p-0">
        {lines.map((row) => {
          if (row.line_type !== 'ayah')
            return (
              <li
                key={row.line_number}
                className="bg-ui-background py-2 text-center font-semibold text-ui-primary"
              >
                {row.line_type === 'surah_name'
                  ? `Surah ${row.surah_number}`
                  : 'Bismillah'}
              </li>
            )

          const count = row.last_word_id - row.first_word_id + 1

          return (
            <li key={row.line_number}>
              <details>
                <summary className="flex min-h-12 cursor-pointer items-center gap-3 text-sm">
                  <span className="w-5 text-ui-muted">
                    <span className="sr-only">Line </span>

                    {row.line_number}
                  </span>

                  <span aria-hidden="true" className="flex flex-1 justify-end">
                    <span
                      className="h-2 rounded-full bg-ui-primary"
                      style={{
                        width: `${(count / longest) * 100}%`,
                        marginInline: row.is_centered ? 'auto' : undefined,
                      }}
                    />
                  </span>

                  <span className="w-18 text-end font-semibold">
                    {count} {count === 1 ? 'word' : 'words'}
                  </span>
                </summary>

                <p className="pb-3 text-center text-sm">
                  {row.is_centered ? 'Centered' : 'Not centered'} · Word IDs{' '}
                  {row.first_word_id}–{row.last_word_id}
                </p>
              </details>
            </li>
          )
        })}
      </ol>
    </figure>
  )
}
