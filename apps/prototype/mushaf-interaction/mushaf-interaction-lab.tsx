import { Button } from '@scratch-pages/ui'
import { useState } from 'react'
import {
  MushafPage,
  type WordReference,
} from '../src/features/mushaf/mushaf-page'
import { prototypeShellClassName } from '../src/app/prototype-shell'

export default function MushafInteractionLab() {
  const [words, setWords] = useState<readonly WordReference[]>([])

  return (
    <main
      className={`${prototypeShellClassName} min-h-dvh bg-ui-background px-4 py-5 font-ui-body text-ui-foreground`}
    >
      <div className="mx-auto grid max-w-96 gap-4">
        <a
          className="inline-flex min-h-11 w-fit items-center text-ui-primary underline-offset-4 focus-visible:outline-3 focus-visible:outline-ui-focus"
          href={import.meta.env.BASE_URL}
        >
          ← All prototypes
        </a>
        <h1 className="m-0 font-ui-heading text-2xl font-bold">
          Mushaf interaction lab
        </h1>
        <p className="m-0 text-sm text-ui-muted">
          Select words to highlight them. Select a highlighted word again to
          clear it.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={() => setWords([])}>
            Clear highlights
          </Button>
          <span className="text-sm text-ui-muted" role="status">
            {words.length} highlighted
          </span>
        </div>
        <MushafPage
          number={1}
          highlightedWords={words}
          onWordActivate={({ ref }) =>
            setWords((previous) =>
              previous.includes(ref)
                ? previous.filter((word) => word !== ref)
                : [...previous, ref],
            )
          }
        />
      </div>
    </main>
  )
}
