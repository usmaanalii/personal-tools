// biome-ignore-all lint/suspicious/noArrayIndexKey: Positions identify immutable imported blocks and their ordered contents.
import { Input } from '@scratch-pages/ui'
import type { PreviewBlock, VisualBlock } from './study-visual-blocks'

const shapes = {
  circle: { name: 'Circle', glyph: '○' },
  square: { name: 'Square', glyph: '□' },
  triangle: { name: 'Triangle', glyph: '△' },
}

export function StudyVisualAnswer({
  blocks,
  onImage,
}: {
  readonly blocks: readonly PreviewBlock[]
  readonly onImage?: (position: number, file: File | undefined) => void
}) {
  if (!blocks.length) return null

  return (
    <ol aria-label="Visual answer" className="my-3 grid list-none gap-3 p-0">
      {blocks.map((block, position) => (
        <li
          key={position}
          className="min-w-0 border-t border-ui-border py-3 wrap-anywhere"
        >
          {block.kind === 'unsupported' ? (
            <>
              <p>Unsupported block · Add a text fallback.</p>

              <label htmlFor={`fallback-${position}`} className="grid gap-1">
                Text fallback
                <Input
                  id={`fallback-${position}`}
                  name={`fallback-${position}`}
                  defaultValue={block.fallback}
                  pattern=".*\S.*"
                  title="Enter a text fallback."
                  maxLength={16_000}
                  dir="auto"
                  required
                />
              </label>
            </>
          ) : (
            <VisualBlockContent block={block} />
          )}

          {block.kind === 'image' && onImage && (
            <div className="grid gap-1">
              {!block.attachment && (
                <p>Missing private image · The description will be saved.</p>
              )}

              <label className="grid gap-1">
                Attach image privately
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="w-full"
                  onChange={(event) =>
                    onImage(position, event.currentTarget.files?.[0])
                  }
                />
              </label>
            </div>
          )}
        </li>
      ))}
    </ol>
  )
}

function VisualBlockContent({ block }: { readonly block: VisualBlock }) {
  switch (block.kind) {
    case 'table':
      return (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse" dir="auto">
            <caption className="text-start font-semibold" dir="auto">
              {block.label}
            </caption>

            <thead>
              <tr>
                {block.columns.map((column, index) => (
                  <th
                    key={index}
                    scope="col"
                    className="border-b border-ui-border p-2 text-start"
                  >
                    <bdi>{column}</bdi>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {block.rows.map((row, index) => (
                <tr key={index}>
                  {row.map((cell, column) => (
                    <td key={column} className="border-b border-ui-border p-2">
                      <bdi>{cell}</bdi>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    case 'diagram':
      return (
        <div dir="auto">
          <p className="font-semibold">{block.label}</p>

          <ol aria-label={block.label} className="grid gap-2">
            {block.steps.map((step, index) => (
              <li key={index}>
                <bdi>{step}</bdi>
              </li>
            ))}
          </ol>
        </div>
      )
    case 'shape':
      return (
        <div className="flex flex-wrap items-center gap-3">
          <span aria-hidden="true" className="text-2xl">
            {shapes[block.shape].glyph}
          </span>

          <p>
            <bdi>{block.label}</bdi> · <span>{shapes[block.shape].name}</span>
          </p>
        </div>
      )
    case 'chart': {
      const max = block.points.reduce(
        (largest, point) => Math.max(largest, Math.abs(point.value)),
        1,
      )

      return (
        <div>
          <p className="font-semibold" dir="auto">
            {block.label}
          </p>

          <ul aria-label={block.label} className="grid list-none gap-2 p-0">
            {block.points.map(({ label, value }, index) => (
              <li key={index}>
                <p>
                  <bdi>{label}</bdi> · <bdi>{value}</bdi>
                </p>

                <div
                  aria-hidden="true"
                  className="grid h-2 grid-cols-2 rounded-ui-control bg-ui-background"
                >
                  <span
                    className="justify-self-end rounded-ui-control bg-ui-primary"
                    style={{
                      width: value < 0 ? `${(-value / max) * 100}%` : 0,
                    }}
                  />

                  <span
                    className="rounded-ui-control bg-ui-primary"
                    style={{ width: value > 0 ? `${(value / max) * 100}%` : 0 }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )
    }
    case 'image':
      return (
        <figure className="m-0 grid gap-1">
          <figcaption className="font-semibold" dir="auto">
            {block.label}
          </figcaption>

          {block.attachment ? (
            <img
              src={block.attachment}
              alt={block.description}
              className="max-h-80 max-w-full object-contain"
            />
          ) : (
            <p dir="auto">{block.description}</p>
          )}

          {block.reference && (
            <a
              href={block.reference}
              className="inline-block min-h-11 py-2 text-ui-primary underline"
            >
              Image reference
            </a>
          )}
        </figure>
      )
    case 'text':
      return (
        <p className="whitespace-pre-wrap" dir="auto">
          {block.text}
        </p>
      )
  }
}
