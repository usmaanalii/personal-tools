import { Button, Icon } from '@scratch-pages/ui'
import { useMutation } from '@tanstack/react-query'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  type ReadingAccount,
  useReadingQuery,
} from '../src/app/reading-settings'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import {
  editionLabels,
  editionSchema,
} from '../src/features/mushaf/mushaf-source'
import { layoutNames } from '../src/features/mushaf/reading-layout'
import { StudySelect } from '../src/features/quran/study-select'
import { studyWorks } from '../src/features/quran/study-works'
import book from './book.webp'
import { LayoutPicker } from './layout-picker'

type Preferences = Awaited<ReturnType<ReadingAccount['reading']['load']>>
type Section = 'reading' | 'sources'

const editStyle =
  'border-ui-foreground! bg-transparent! px-5! text-base! font-medium! hover:enabled:bg-ui-background!'

function SourceRow({
  label,
  kind,
  sources,
}: {
  readonly label: string
  readonly kind: keyof typeof studyWorks
  readonly sources: Preferences['sources']
}) {
  const title =
    studyWorks[kind].find(([id]) => id === sources?.[kind])?.[1] ?? 'None'

  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-0 border-b border-solid border-[#ceded9] py-3">
      <dt>{label}</dt>

      <dd
        className="m-0 ml-auto font-medium"
        dir="auto"
        lang={/\p{Script=Arabic}/u.test(title) ? 'ar' : 'en'}
      >
        {title}
      </dd>
    </div>
  )
}

function Confirmation({ children }: { readonly children: string }) {
  return (
    <p
      role="status"
      className="m-0 flex items-center gap-2 border-0 border-b border-solid border-[#ceded9] bg-white py-3 font-semibold text-ui-primary"
    >
      <Icon name="check" />

      {children}
    </p>
  )
}

function EditionPicker({
  edition,
  disabled,
  onChange,
}: {
  readonly edition: Preferences['edition']
  readonly disabled: boolean
  readonly onChange: (edition: Preferences['edition']) => void
}) {
  const needsQul = edition === 'foundation-1441h'

  return (
    <>
      <label className="grid gap-1 font-semibold">
        Mushaf edition
        <select
          className="ui-field w-full min-w-0 font-normal"
          aria-describedby={needsQul ? 'edition-notice' : undefined}
          value={edition}
          disabled={disabled}
          onChange={(event) =>
            onChange(editionSchema.parse(event.currentTarget.value))
          }
        >
          {editionSchema.options.map((value) => (
            <option key={value} value={value}>
              {editionLabels[value]}
            </option>
          ))}
        </select>
      </label>

      {needsQul && (
        <p
          id="edition-notice"
          role="status"
          className="mt-2 mb-0 flex items-center gap-2 rounded-ui-control bg-amber-50 p-3 text-sm text-amber-950"
        >
          <Icon name="alert" />
          Vocabulary practice and Review need a QUL edition.
        </p>
      )}
    </>
  )
}

function useEditorFocus(editor: Section | undefined) {
  const readingPanel = useRef<HTMLElement>(null)
  const sourcesPanel = useRef<HTMLElement>(null)
  const previousEditor = useRef<Section>(undefined)

  useLayoutEffect(() => {
    const section = editor ?? previousEditor.current
    previousEditor.current = editor

    if (!section) return

    const panel = section === 'reading' ? readingPanel : sourcesPanel

    if (editor) {
      panel.current?.querySelector('select')?.focus()

      return
    }

    if (document.activeElement === document.body)
      panel.current?.querySelector('button')?.focus()
  }, [editor])

  return { readingPanel, sourcesPanel }
}

export function ReadingSettings(account: ReadingAccount) {
  const client = useAccountQueryClient()
  const settings = useReadingQuery(account, client)
  const [editor, setEditor] = useState<Section>()
  const [draft, setDraft] = useState<Partial<Preferences>>({})
  const [saved, setSaved] = useState<Section>()
  const { readingPanel, sourcesPanel } = useEditorFocus(editor)
  const save = useMutation(
    {
      mutationFn: ({ edition, layout, sources }: Preferences) =>
        account.reading.save(account.accountId, edition, layout, sources),
      networkMode: 'always',
      onSuccess: async (_, preferences) => {
        const queryKey = ['reading', account.accountId]

        await client.cancelQueries({ queryKey })
        client.setQueryData(queryKey, preferences)
        setSaved(editor)
        setEditor(undefined)
      },
    },
    client,
  )

  if (settings.isPending)
    return (
      <p role="status" className="mx-4">
        Loading reading settings…
      </p>
    )
  if (settings.isError)
    return (
      <p role="alert" className="mx-4">
        Could not load reading settings.{' '}
        <Button onClick={() => void settings.refetch()}>Retry</Button>
      </p>
    )

  const { edition, layout, sources } = settings.data
  const preferences = { ...settings.data, ...draft }

  function edit(section: Section) {
    save.reset()
    setDraft({})
    setSaved(undefined)
    setEditor(section)
  }

  function change(values: Partial<Preferences>) {
    save.reset()
    setDraft({ ...draft, ...values })
  }

  function changeSource(kind: keyof typeof studyWorks, value: string) {
    change({ sources: { ...preferences.sources, [kind]: value || undefined } })
  }

  const saveLabel = save.isError ? 'Try again' : 'Save changes'
  const actions = (
    <div className="mt-4 grid grid-cols-1 gap-3 @min-[19rem]:grid-cols-[2fr_3fr]">
      {save.isError && (
        <p
          role="alert"
          className="col-span-full m-0 flex items-center gap-2 text-sm font-medium text-ui-error"
        >
          <Icon name="alert" />
          Couldn’t save. Your choices are still here.
        </p>
      )}

      <Button
        variant="outline"
        className={editStyle}
        disabled={save.isPending}
        onClick={() => setEditor(undefined)}
      >
        Cancel
      </Button>

      <Button
        disabled={save.isPending}
        onClick={() => save.mutate(preferences)}
      >
        {saveLabel}
      </Button>

      {save.isPending && (
        <p role="status" className="col-span-full m-0 text-center">
          Saving…
        </p>
      )}
    </div>
  )

  return (
    <>
      <section
        ref={readingPanel}
        aria-labelledby="reading-heading"
        className="flex flex-col lg:row-span-2"
      >
        <div className="grid flex-1 items-center bg-[#dff6ec] sm:rounded-lg">
          {editor === 'reading' ? (
            <div className="p-4 sm:p-6">
              <h2 id="reading-heading" className="m-0 mb-3 font-serif text-3xl">
                Reading
              </h2>

              <EditionPicker
                edition={preferences.edition}
                disabled={save.isPending}
                onChange={(edition) => change({ edition })}
              />

              <LayoutPicker
                layout={preferences.layout}
                disabled={save.isPending}
                onChange={(layout) => change({ layout })}
              />

              {actions}
            </div>
          ) : (
            <div className="mx-auto grid w-full max-w-lg grid-cols-1 items-center py-4 @min-[19rem]:grid-cols-2">
              <img
                src={book}
                alt=""
                width="640"
                height="640"
                className="mx-auto h-auto w-full @max-[19rem]:max-w-36"
              />

              <div className="pr-4 pl-2 @max-[19rem]:text-center">
                <h2 id="reading-heading" className="m-0 font-serif text-3xl">
                  Reading
                </h2>

                <p className="mt-2 mb-0 text-lg font-semibold">
                  {editionLabels[edition]}
                </p>

                <p className="mt-0 mb-3 text-lg">{layoutNames[layout]}</p>

                <Button
                  variant="outline"
                  size="compact"
                  className={editStyle}
                  aria-label="Edit reading"
                  disabled={!!editor}
                  onClick={() => edit('reading')}
                >
                  Edit
                </Button>
              </div>
            </div>
          )}
        </div>

        {saved === 'reading' && (
          <div className="px-4">
            <Confirmation>Reading settings saved.</Confirmation>
          </div>
        )}
      </section>

      <section
        ref={sourcesPanel}
        aria-labelledby="sources-heading"
        className="min-w-0 px-4 pt-6 sm:px-6 lg:rounded-t-lg lg:border lg:border-b-0 lg:border-solid lg:border-[#ceded9]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="sources-heading" className="m-0 font-serif text-2xl">
            Translation and tafsir
          </h2>

          {editor !== 'sources' && (
            <Button
              variant="outline"
              size="compact"
              className={editStyle}
              aria-label="Edit translation and tafsir"
              disabled={!!editor}
              onClick={() => edit('sources')}
            >
              Edit
            </Button>
          )}
        </div>

        {editor === 'sources' ? (
          <>
            <p className="mt-1 mb-3">
              Mushaf Reader and Quran Word Sources use both defaults. Hifz
              Revision Planner shows English translations and Arabic tafsir.
            </p>

            <fieldset
              disabled={save.isPending}
              className="m-0 grid min-w-0 gap-3 border-0 border-t border-solid border-[#ceded9] px-0 pt-3 pb-0 font-semibold"
            >
              <StudySelect
                kind="translation"
                label="Translation"
                value={preferences.sources?.translation ?? ''}
                onChange={(value) => changeSource('translation', value)}
              />

              <StudySelect
                kind="tafsir"
                label="Tafsir"
                value={preferences.sources?.tafsir ?? ''}
                onChange={(value) => changeSource('tafsir', value)}
              />
            </fieldset>

            {actions}
          </>
        ) : (
          <dl className="m-0 mt-3 border-0 border-t border-solid border-[#ceded9]">
            <SourceRow
              kind="translation"
              label="Translation"
              sources={sources}
            />

            <SourceRow kind="tafsir" label="Tafsir" sources={sources} />
          </dl>
        )}

        {saved === 'sources' && (
          <Confirmation>Translation and tafsir saved.</Confirmation>
        )}
      </section>
    </>
  )
}
