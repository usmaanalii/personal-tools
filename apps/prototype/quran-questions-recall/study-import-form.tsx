import { Button, Input } from '@scratch-pages/ui'
import type { SavedAnswer } from '../src/features/study/qaf-comparison'
import {
  verifyComparison,
  verifyExplanation,
} from '../src/features/study/verify-comparison'
import { verifyOccurrences } from './verify-occurrences'
import { verifySequence } from './verify-sequence'
import { ComparisonPreview } from './comparison-answer'
import { useReadingEdition } from '../src/app/reading-settings'
import { useEffect, useRef, useState } from 'react'
import { StudyAnswerSources, StudyQafEvidence } from './study-answer-sources'
import {
  captureInstruction,
  captureSample,
  getImportId,
  getImportPositions,
  type ImportEntry,
  type ImportPosition,
  parseCapture,
} from './study-import'
import {
  describeStudyLocation,
  formatPassage,
  studyPassageKey,
} from '@prototype/src/features/study/study-passages'
import { readStudyImage } from './questions/private-image'
import { StudyVisualAnswer } from '@prototype/src/features/study/study-visual-answer'
import {
  prepareVisualBlocks,
  type VisualBlock,
} from '@prototype/src/features/study/study-visual-blocks'
import {
  answerLimit,
  type QuestionContent,
  questionLimit,
} from '@prototype/src/features/study/study-question-client'

const textareaClass =
  'w-full rounded-ui-control border border-ui-border bg-ui-background px-3 py-2'

type VerifiedCapture = {
  readonly id: string
  readonly verified: SavedAnswer
  readonly passages: NonNullable<QuestionContent['passages']>
}

type Preview =
  | VerifiedCapture
  | {
      readonly id: string
      readonly entry: ImportEntry
      readonly support: NonNullable<QuestionContent['answer_support']>
      readonly positions: readonly ImportPosition[]
    }

function getPreviewError(error: unknown) {
  if (error instanceof SyntaxError) return 'Paste one valid JSON object.'
  if (error instanceof Error) return error.message

  return 'Could not prepare the answer. Try again.'
}

export function StudyImportForm({
  busy,
  saveFailed,
  onPrepare,
  onSave,
  onCancel,
}: {
  readonly busy: boolean
  readonly saveFailed: boolean
  readonly onPrepare: () => void
  readonly onSave: (
    content: QuestionContent,
    id: string,
  ) => Promise<'review' | undefined>
  readonly onCancel: () => void
}) {
  const jsonInput = useRef<HTMLTextAreaElement>(null)
  const questionInput = useRef<HTMLInputElement>(null)
  const comparisonHeading = useRef<HTMLHeadingElement>(null)
  const saveButton = useRef<HTMLButtonElement>(null)
  const preparation = useRef<AbortController>(null)
  const edition = useReadingEdition()
  const [preview, setPreview] = useState<Preview>()
  const [preparing, setPreparing] = useState(false)
  const [errors, setErrors] = useState<readonly string[]>([])
  const [copyStatus, setCopyStatus] = useState('')
  const [attachments, setAttachments] = useState<
    Readonly<Record<number, string>>
  >({})
  const [readingImage, setReadingImage] = useState(false)
  const [keepUnlinked, setKeepUnlinked] = useState(false)
  const hasUnlinked =
    preview &&
    'positions' in preview &&
    preview.positions.some((position) => 'message' in position)
  const canSave = !busy && !readingImage && (!hasUnlinked || keepUnlinked)
  const [imageError, setImageError] = useState('')
  const blocks =
    preview && 'entry' in preview
      ? prepareVisualBlocks(preview.entry.blocks).map((block, index) =>
          block.kind === 'image' && attachments[index]
            ? { ...block, attachment: attachments[index] }
            : block,
        )
      : []

  useEffect(() => {
    jsonInput.current?.focus()

    return () => preparation.current?.abort()
  }, [])
  useEffect(() => {
    const active = document.activeElement

    if (active !== document.body && !jsonInput.current?.form?.contains(active))
      return

    if (errors.length || !preview) {
      jsonInput.current?.focus()
      return
    }

    const target = questionInput.current ?? comparisonHeading.current
    target?.focus()
  }, [preview, errors])

  useEffect(() => {
    if (saveFailed && !busy && document.activeElement === document.body)
      saveButton.current?.focus()
  }, [saveFailed, busy])

  async function prepare(raw: string) {
    onPrepare()
    setPreview(undefined)
    setErrors([])
    setAttachments({})
    setKeepUnlinked(false)
    setImageError('')
    const controller = new AbortController()
    preparation.current = controller

    try {
      const value: unknown = JSON.parse(raw)
      const parsed = parseCapture(value)
      if (!parsed.success) {
        setErrors(
          parsed.error.issues.map(
            ({ path, message }) =>
              `${path.join('.') || 'Capture'} · ${message}`,
          ),
        )
        return
      }

      const entry = parsed.data
      if (entry.version === 2 && entry.type === 'sequence') {
        const [id, { passages }] = await Promise.all([
          getImportId(entry),
          verifySequence(entry, edition, controller.signal),
        ])

        controller.signal.throwIfAborted()
        setPreview({ id, verified: { original: raw, entry }, passages })
        return
      }

      if (entry.version === 2 && entry.type === 'occurrences') {
        const [id, { hits, passages }] = await Promise.all([
          getImportId(entry),
          verifyOccurrences(entry, edition, controller.signal),
        ])
        controller.signal.throwIfAborted()
        setPreview({ id, verified: { original: raw, entry, hits }, passages })
        return
      }

      if (entry.version === 2 && entry.type === 'explanation') {
        const [id, { spans, passages }] = await Promise.all([
          getImportId(entry),
          verifyExplanation(entry, edition, controller.signal),
        ])
        controller.signal.throwIfAborted()
        setPreview({ id, verified: { original: raw, entry, spans }, passages })
        return
      }

      if (entry.version === 2) {
        const [id, { matches, passages }] = await Promise.all([
          getImportId(entry),
          verifyComparison(entry, edition, controller.signal),
        ])
        controller.signal.throwIfAborted()
        setPreview({
          id,
          verified: { original: raw, entry, matches },
          passages,
        })
        return
      }

      const [id, positions] = await Promise.all([
        getImportId(entry),
        getImportPositions(entry, controller.signal, edition),
      ])
      controller.signal.throwIfAborted()
      setPreview({
        id,
        entry,
        positions,
        support: {
          quotation: entry.quotation,
          memory_cue: entry.memoryCue,
          sources: entry.sources.map((source) => ({
            ...source,
            id: crypto.randomUUID(),
          })),
        },
      })
    } catch (error) {
      if (!controller.signal.aborted) setErrors([getPreviewError(error)])
    } finally {
      if (!controller.signal.aborted) setPreparing(false)
    }
  }

  async function copyInstruction() {
    try {
      await navigator.clipboard.writeText(captureInstruction)
      setCopyStatus('Capture instruction copied.')
    } catch {
      setCopyStatus('Select the capture instruction and copy it.')
    }
  }

  async function attachImage(position: number, file: File | undefined) {
    setAttachments(({ [position]: _previous, ...remaining }) => remaining)
    setImageError('')

    if (!file) return

    setReadingImage(true)

    try {
      const data = await readStudyImage(file)
      setAttachments((current) => ({ ...current, [position]: data }))
    } catch (error) {
      setImageError(
        error instanceof Error ? error.message : 'Could not read the image.',
      )
    } finally {
      setReadingImage(false)
    }
  }

  function save(fields: FormData, capture: Preview) {
    if ('verified' in capture) {
      const { verified, passages, id } = capture
      const { question, answer } = verified.entry
      const details = { [verified.entry.type]: verified }

      void onSave(
        {
          question,
          answer,
          passages,
          capture_details: { summary: '', qaf_works: [], ...details },
        },
        id,
      )
      return
    }

    const question = String(fields.get('question') ?? '').trim()
    if (!question) return

    const passages = capture.positions.flatMap((position) =>
      'matched' in position ? position.passages : [],
    )
    const unlinked = capture.positions.flatMap((position) =>
      'message' in position ? [position] : [],
    )
    const savedBlocks = blocks.map(
      (block, index): VisualBlock =>
        block.kind === 'unsupported'
          ? {
              kind: 'text',
              text: String(fields.get(`fallback-${index}`) ?? '').trim(),
            }
          : block,
    )
    if (savedBlocks.some((block) => block.kind === 'text' && !block.text))
      return

    void onSave(
      {
        question,
        answer: String(fields.get('explanation') ?? '').trim() || null,
        answer_support: capture.support,
        passages: [
          ...new Map(
            passages.map((passage) => [studyPassageKey(passage), passage]),
          ).values(),
        ],
        capture_details: {
          summary: String(fields.get('summary') ?? '').trim(),
          qaf_works: capture.entry.qafWorks,
          ...(savedBlocks.length > 0 && { blocks: savedBlocks }),
          ...(unlinked.length > 0 && { unlinked_references: unlinked }),
        },
      },
      capture.id,
    )
  }

  return (
    <section
      aria-label="Paste a ChatGPT answer"
      className="grid min-w-0 gap-3 bg-ui-surface"
    >
      <div hidden={Boolean(preview)}>
        <details>
          <summary className="min-h-11 cursor-pointer py-2">
            Capture instruction and sample
          </summary>

          <Button
            icon="copy"
            variant="ghost"
            size="compact"
            onClick={() => void copyInstruction()}
          >
            Copy capture instruction
          </Button>

          <p role="status">{copyStatus}</p>

          <pre className="whitespace-pre-wrap wrap-anywhere">
            {captureInstruction.split(captureSample)[0]}
          </pre>

          <pre className="whitespace-pre-wrap wrap-anywhere">
            {captureSample}
          </pre>
        </details>

        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (preparing || busy || readingImage) return

            setPreparing(true)
            void prepare(jsonInput.current?.value ?? '')
          }}
        >
          <label htmlFor="study-import-json">Capture JSON</label>

          <p id="study-import-hint" className="my-0 text-sm">
            Paste one version 1 answer or a version 2 comparison, explanation,
            occurrences or sequence answer. For conversation files, use Import
            Qaf chats.
          </p>

          <textarea
            id="study-import-json"
            ref={jsonInput}
            className={textareaClass}
            rows={5}
            spellCheck={false}
            aria-invalid={Boolean(errors.length)}
            aria-describedby={
              errors.length ? 'study-import-errors' : 'study-import-hint'
            }
            onChange={() => {
              setPreview(undefined)

              if (errors.length) setErrors([])
            }}
            disabled={busy || preparing || readingImage}
          />

          {errors.length > 0 && (
            <ul id="study-import-errors" role="alert">
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          )}

          <Button type="submit" disabled={busy || preparing || readingImage}>
            Preview answer
          </Button>

          {preparing && <p role="status">Checking passages…</p>}
        </form>
      </div>

      {preview && (
        <form
          className="grid gap-3"
          aria-labelledby="study-import-preview"
          onSubmit={(event) => {
            event.preventDefault()
            if (canSave) save(new FormData(event.currentTarget), preview)
          }}
        >
          <h2
            id="study-import-preview"
            className="m-0 font-ui-heading text-2xl font-bold text-ui-primary"
          >
            Answer preview
          </h2>

          {'verified' in preview ? (
            <ComparisonPreview
              comparison={preview.verified}
              heading={comparisonHeading}
            />
          ) : (
            <>
              <fieldset
                className="grid min-w-0 gap-2 border-0 p-0"
                disabled={busy}
              >
                <label htmlFor="study-import-question">Question</label>

                <Input
                  id="study-import-question"
                  name="question"
                  dir="auto"
                  ref={questionInput}
                  required
                  pattern=".*\S.*"
                  title="Enter a question."
                  maxLength={questionLimit}
                  defaultValue={preview.entry.question}
                />

                <label htmlFor="study-import-summary">Summary</label>

                <textarea
                  id="study-import-summary"
                  name="summary"
                  className={textareaClass}
                  dir="auto"
                  rows={2}
                  maxLength={answerLimit}
                  defaultValue={preview.entry.summary}
                />
              </fieldset>

              {preview.positions.length > 0 && (
                <ul aria-label="Positions" className="grid gap-2">
                  {preview.positions.map((position, index) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: Preview positions follow the original reference order.
                    <li key={index}>
                      <bdi>{position.reference}</bdi>

                      {position.word && (
                        <>
                          {' '}
                          · <bdi lang="ar">{position.word}</bdi>
                        </>
                      )}

                      <p>
                        {'matched' in position
                          ? `Matched ${formatPassage(position.matched)} · ${describeStudyLocation(position.matched.location)}`
                          : position.message}
                      </p>
                    </li>
                  ))}
                </ul>
              )}

              {hasUnlinked && (
                <label className="flex min-h-11 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-ui-primary"
                    checked={keepUnlinked}
                    disabled={busy}
                    onChange={(event) => setKeepUnlinked(event.target.checked)}
                  />
                  Keep unverified references unlinked
                </label>
              )}

              <details className="min-w-0 border-y border-ui-border">
                <summary className="min-h-11 cursor-pointer py-3 font-semibold text-ui-primary">
                  Answer, sources and visuals
                </summary>

                <label htmlFor="study-import-explanation">Explanation</label>

                <textarea
                  id="study-import-explanation"
                  name="explanation"
                  className={textareaClass}
                  dir="auto"
                  rows={4}
                  disabled={busy}
                  maxLength={answerLimit}
                  defaultValue={preview.entry.explanation}
                />

                <fieldset
                  className="min-w-0 border-0 p-0"
                  disabled={busy || readingImage}
                >
                  <StudyVisualAnswer
                    blocks={blocks}
                    onImage={(position, file) =>
                      void attachImage(position, file)
                    }
                  />
                </fieldset>

                {imageError && <p role="alert">{imageError}</p>}

                <StudyAnswerSources support={preview.support} />

                <StudyQafEvidence works={preview.entry.qafWorks} />
              </details>
            </>
          )}

          {saveFailed && (
            <p role="alert">Could not save the imported answer. Try again.</p>
          )}

          <Button ref={saveButton} type="submit" disabled={!canSave}>
            Save imported answer
          </Button>

          <Button
            variant="ghost"
            icon="edit"
            disabled={busy || readingImage}
            onClick={() => setPreview(undefined)}
          >
            Edit capture JSON
          </Button>
        </form>
      )}

      <Button
        icon="close"
        size="compact"
        variant="ghost"
        disabled={busy}
        onClick={onCancel}
      >
        Cancel import
      </Button>
    </section>
  )
}
