import type { Meta, StoryObj } from '@storybook/react-vite'
import { within } from '@testing-library/dom'
import { useRef, useState } from 'react'
import { Button } from '@scratch-pages/ui'
import type { StudyQuestion } from '../src/features/study/study-question-client'
import { getReviewSchedule, type StudyReview } from './study-review-schedule'
import QuranQuestionsRecallPage, {
  studyShell,
} from './quran-questions-recall-page'
import { StudyHistoryForm } from './study-history-form'
import { StudyRecallSession } from './recall/recall-session'
import { flagKey, useSavedFlags } from './recall/saved-flags'
import { StudyQuestionEditor } from './study-question-editor'
import { SavedAnswerText } from './qaf-answer'
import history from './test-utils/qaf-history.json'
import { StudyMemoryMap } from './study-memory-map'
import { StudyPage } from './mushaf/study-page'
import { StudyReader } from './mushaf/study-reader'
import { useStudyMushaf } from './mushaf/use-study-mushaf'
import { useQuestionDraft } from './questions/use-question-draft'
import { observation } from './study-mistakes'
import { getReferencedWords } from '../src/features/study/study-mushaf-location'
import { useReadingControls } from '../src/features/mushaf/reading-controls'
import { StudyQuestionList } from './study-question-list'
import { QuestionDetail } from './questions/question-detail'
import { UndoRemoval, useQuestionRemoval } from './questions/question-removal'
import { ComparisonAnswer, ComparisonPreview } from './comparison-answer'
import {
  buildExplanationExample,
  buildReadingExample,
  comparison,
} from './test-utils/saved-comparison'
import { ProtectedPage } from './mushaf/protected-page'
import { buildPageExamples } from './test-utils/page-practice'
import { buildOccurrencesExample } from './test-utils/saved-occurrences'
import { buildSequenceExample } from './test-utils/saved-sequence'
import { ReadingComparison as ComparisonCue } from './mushaf/reading-comparison'
import { createQulSource } from '../src/features/mushaf/mushaf-pages'
import { getQulPassagePage } from '../src/features/mushaf/qul-passage-page'
import { MushafPage } from '../src/features/mushaf/mushaf-page'

const meta = {
  title: 'Prototypes/Quran Questions & Recall',
  id: 'quran-questions-recall',
  component: StudyQuestionList,
  tags: ['autodocs'],
  args: {
    headingRef: null,
    questions: undefined,
    failed: false,
    onOpen: () => {},
  },
} satisfies Meta<typeof StudyQuestionList>

export default meta
type Story = StoryObj<typeof meta>

export const Loading: Story = {}
export const Empty: Story = { args: { questions: [] } }
export const Failure: Story = { args: { failed: true } }

const examples: readonly StudyQuestion[] = [
  {
    id: 'cb1e3ec0-024d-4c92-b174-c45dda0bfff3',
    question: 'Which word begins the opening aayah?',
    answer: 'Read the first word with the next word.',
    edition: 'qul-1405h',
    page: 1,
    surah: 1,
    aayah: 1,
    word: '1:1:1',
    passages: [{ surah: 1, start: 2, end: 2 }],
    favourite: true,
  },
  {
    id: '9d24fbe5-d88e-47d6-81bb-4697d759d642',
    question: 'How can I practise similar openings?',
    answer: null,
    edition: null,
    page: null,
    surah: null,
    aayah: null,
    word: null,
  },
]

function LibraryExample() {
  const [questions, setQuestions] = useState(examples)
  const [selected, setSelected] = useState<StudyQuestion['id']>()
  const trigger = useRef<HTMLAnchorElement>(null)
  const detail = questions.find(({ id }) => selected === id)
  const heading = useRef<HTMLHeadingElement>(null)
  const mushaf = useStudyMushaf(1, () => {}, detail?.id)
  const removal = useQuestionRemoval({
    lifetime: useRef(new AbortController()),
    client: {
      remove: async (id) => questions.find((item) => item.id === id),
      save: async (question) => setQuestions((items) => [question, ...items]),
    },
    onRemoved: (id) => {
      setQuestions((items) => items.filter((item) => item.id !== id))
      setSelected(undefined)
    },
    reload: async () => {},
    onExpired: () => {},
    focusNotes: () => heading.current?.focus(),
  })

  return (
    <main className={studyShell}>
      <div className="mx-auto max-w-xl px-4">
        <div hidden={Boolean(detail)}>
          <StudyQuestionList
            questions={questions}
            failed={false}
            headingRef={heading}
            onOpen={(question, link) => {
              trigger.current = link
              setSelected(question.id)
            }}
          />
        </div>

        <UndoRemoval actions={removal} />

        {detail && (
          <QuestionDetail
            menu={null}
            accountId="storybook"
            page={1}
            detail={detail}
            questions={questions}
            comparing={false}
            mushaf={mushaf}
            showOriginalPage={false}
            updateQuestion={async (question, changes) =>
              setQuestions((items) =>
                items.map((item) =>
                  item.id === question.id ? { ...item, ...changes } : item,
                ),
              )
            }
            removalActions={removal}
            onFollowUp={undefined}
            onClose={() => {
              setSelected(undefined)
              requestAnimationFrame(() => trigger.current?.focus())
            }}
          />
        )}
      </div>
    </main>
  )
}

export const SavedQuestions: Story = {
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        story:
          'Search for 1:1, open the question and expand Study tools. Try Remove question and Undo removal. Reload to reset the examples. Reader navigation and follow-up creation require the app.',
      },
    },
  },
  render: () => <LibraryExample />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('searchbox'), 'opening')
  },
}

function QuestionEditorExample() {
  const [question, setQuestion] = useState<StudyQuestion>({
    id: '9d24fbe5-d88e-47d6-81bb-4697d759d642',
    question: 'How do these two openings differ?',
    answer: 'Compare the first words.',
    edition: 'qul-1405h',
    page: 320,
    surah: 20,
    aayah: 118,
    word: '20:118:1',
  })
  const failOnce = useRef(true)

  return (
    <div className={`${studyShell} mx-auto min-h-svh max-w-xl p-4`}>
      <StudyQuestionEditor
        question={question}
        onStartEdit={() => {}}
        onUpdate={async (changes) => {
          if (failOnce.current) {
            failOnce.current = false
            throw new Error('Simulated save failure')
          }

          setQuestion({ ...question, ...changes })
        }}
      />
    </div>
  )
}

export const QuestionEditor: Story = {
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        story:
          'Add 20:119 to the question on 20:118. The first save fails. Retry and reopen the editor to see the saved passages. Reload to reset the example.',
      },
    },
  },
  render: () => <QuestionEditorExample />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Edit question' }))
  },
}

const mapQuestion = {
  id: crypto.randomUUID(),
  question: 'How do these aayahs connect?',
  answer: 'Consider the change of speaker.',
  page: null,
  edition: null,
  surah: null,
  aayah: null,
  word: null,
}

export const MemorisationMap: Story = {
  parameters: { layout: 'fullscreen' },
  beforeEach: () => {
    const mapKey = `study-map:storybook:${mapQuestion.id}`
    const transitionsKey = `study-transitions:storybook:${mapQuestion.id}`
    const sections = [
      { start: 65, end: 65, theme: 'Worship and patience' },
      { start: 66, end: 67, theme: 'Resurrection' },
      { start: 68, end: 70, theme: 'Gathering' },
    ].map(({ start, end, theme }) => ({
      id: crypto.randomUUID(),
      passage: { surah: 19, start, end },
      theme,
      cue: '',
    }))

    localStorage.setItem(mapKey, JSON.stringify(sections))
    localStorage.setItem(
      transitionsKey,
      JSON.stringify([{ passage: { surah: 19, start: 65, end: 66 } }]),
    )

    return () => {
      localStorage.removeItem(mapKey)
      localStorage.removeItem(transitionsKey)
    }
  },
  render: () => (
    <div className={`${studyShell} mx-auto max-w-xl p-4`}>
      <StudyMemoryMap
        accountId="storybook"
        question={mapQuestion}
        onOpen={() => {}}
      />
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByText('Memorisation map'))
    await userEvent.click(canvas.getByText('Practise transitions'))
  },
}

export const Sequence: Story = {
  parameters: { layout: 'padded' },
  render: () => (
    <div className="mx-auto max-w-xl bg-ui-surface font-ui-body text-ui-foreground">
      <ComparisonPreview
        comparison={buildSequenceExample().capture_details.sequence}
        heading={null}
      />
    </div>
  ),
}

function buildOpening(surah: number, aayah: number): StudyQuestion {
  const word: StudyQuestion['word'] = `${surah}:${aayah}:1`

  return {
    id: crypto.randomUUID(),
    edition: 'qul-1405h',
    page: getQulPassagePage(word),
    surah,
    aayah,
    word,
    question: `Which word opens ${surah}:${aayah}?`,
    answer: `Check the highlighted opening of ${surah}:${aayah}.`,
  }
}

const savedExamples = [
  buildOpening(2, 58),
  buildOpening(2, 70),
  buildOpening(17, 59),
  buildOpening(19, 65),
]

function RecallExample({
  range = false,
  savedReview = false,
}: {
  readonly range?: boolean
  readonly savedReview?: boolean
}) {
  const reading = useReadingControls('Quran Questions & Recall')
  const passages = range ? [58, 59, 60, 62, 63, 64, 70, 71] : [58, 62, 70]
  const [questions] = useState(() =>
    savedReview
      ? savedExamples
      : passages.map((aayah) => buildOpening(2, aayah)),
  )

  const saved = useSavedFlags('storybook-flagged', questions)

  return (
    <main
      className={`${studyShell} mx-auto box-border min-h-svh max-w-xl p-4 **:box-border`}
    >
      <StudyRecallSession
        saved={saved}
        savedReview={savedReview}
        reading={reading}
        accountId="storybook-flagged"
        questionId={undefined}
        questions={questions}
        returnHref={`${import.meta.env.STORYBOOK_PROTOTYPE_BASE_URL}quran-questions-recall/?page=9`}
      />
    </main>
  )
}

function prepareRecallExample() {
  function clearExample() {
    sessionStorage.removeItem('study-recall:storybook-flagged:library')
    Object.keys(localStorage)
      .filter(
        (key) =>
          key.startsWith('study-review:storybook-flagged:') ||
          key.startsWith('study-flag:storybook-flagged:') ||
          key.startsWith('study-recall-difficult:storybook-flagged:'),
      )
      .forEach((key) => {
        localStorage.removeItem(key)
      })
  }

  clearExample()

  return clearExample
}

export const SavedFlags: Story = {
  parameters: { layout: 'fullscreen' },
  beforeEach: () => {
    const cleanup = prepareRecallExample()

    for (const { id } of savedExamples) {
      localStorage.setItem(flagKey('storybook-flagged', id), '1')
    }

    return cleanup
  },
  render: () => <RecallExample savedReview />,
}

export const FlaggedRecall: Story = {
  parameters: { layout: 'fullscreen' },
  beforeEach: prepareRecallExample,
  render: () => <RecallExample />,
  play: async ({ canvas, userEvent }) => {
    const press = (name: string) =>
      userEvent.click(canvas.getByRole('button', { name }))

    await userEvent.click(canvas.getByRole('radio', { name: 'Missing word' }))
    await press('Start recall')
    await press('Flag question')
    await press('Reveal answer')
    await press('Recalled')
    await press('Reveal answer')
    await press('Recalled')
    await press('Flag question')
    await press('Reveal answer')
    await press('Recalled')
  },
}

export const RangePractice: Story = {
  parameters: { layout: 'fullscreen' },
  beforeEach: prepareRecallExample,
  render: () => <RecallExample range />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.selectOptions(
      canvas.getByLabelText('Choose questions'),
      'Page range',
    )
    await userEvent.type(canvas.getByLabelText('From page'), '9')
    await userEvent.type(canvas.getByLabelText('To page'), '11')
    await canvas.findByRole('button', { name: 'Start range' })
  },
}

export const SequenceRecall: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <div className="mx-auto box-border max-w-xl p-4 **:box-border">
      <ProtectedPage
        questions={[
          {
            id: crypto.randomUUID(),
            ...buildSequenceExample(),
            word: null,
            edition: null,
            page: null,
            surah: null,
            aayah: null,
          },
        ]}
        number={310}
        source={createQulSource(import.meta.env.STORYBOOK_QUL_ASSETS)}
        onRate={(_id, session, rating) => getExampleReview(session, rating)}
      />
    </div>
  ),
}

export const Occurrences: Story = {
  parameters: { layout: 'padded' },
  render: () => (
    <div className="mx-auto max-w-xl bg-ui-surface font-ui-body text-ui-foreground">
      <ComparisonPreview
        comparison={buildOccurrencesExample().capture_details.occurrences}
        heading={null}
      />
    </div>
  ),
}

export const OccurrenceRecall: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <div className="mx-auto box-border max-w-xl p-4 **:box-border">
      <ProtectedPage
        questions={[
          {
            ...buildOccurrencesExample(),
            id: crypto.randomUUID(),
            word: null,
            edition: null,
            page: null,
            surah: null,
            aayah: null,
          },
        ]}
        number={288}
        source={createQulSource(import.meta.env.STORYBOOK_QUL_ASSETS)}
        onRate={(_id, session, rating) => getExampleReview(session, rating)}
      />
    </div>
  ),
}

function HistoryExample() {
  const [source] = useState(() =>
    createQulSource(import.meta.env.STORYBOOK_QUL_ASSETS),
  )
  const [saved, setSaved] = useState<readonly StudyQuestion[]>([])
  const [open, setOpen] = useState<StudyQuestion>()
  const [closed, setClosed] = useState(false)
  const lifetime = useRef(new AbortController())
  const failOnce = useRef(true)

  if (closed)
    return <Button onClick={() => setClosed(false)}>Import Qaf chats</Button>

  return (
    <main className={studyShell}>
      <div className="mx-auto max-w-xl p-4">
        <div hidden={Boolean(open)}>
          <StudyHistoryForm
            source={source}
            questions={saved}
            onOpen={setOpen}
            onClose={() => setClosed(true)}
            reload={async () => saved}
            operations={{
              lifetime,
              onExpired: () => {},
              client: {
                async importQuestion(question) {
                  if (question.parent_id && failOnce.current) {
                    failOnce.current = false
                    throw new Error('Example save failure')
                  }

                  if (saved.some(({ id }) => id === question.id))
                    return 'skipped'

                  setSaved((current) => [...current, question])

                  return 'saved'
                },
              },
            }}
          />
        </div>

        {open && (
          <>
            <Button
              icon="back"
              variant="ghost"
              onClick={() => setOpen(undefined)}
            >
              Back to saved questions
            </Button>

            <h2 dir="auto">{open.question}</h2>

            <SavedAnswerText question={open} />
          </>
        )}
      </div>
    </main>
  )
}

export const QafHistory: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => <HistoryExample />,
  play: async ({ canvas, userEvent }) => {
    const sample = new File([JSON.stringify(history)], 'study-history.json', {
      type: 'application/json',
    })

    const picker = canvas.getByLabelText<HTMLInputElement>('Qaf history file')
    const transfer = new DataTransfer()
    transfer.items.add(sample)
    picker.files = transfer.files
    picker.dispatchEvent(new Event('change', { bubbles: true }))
    await userEvent.click(
      await canvas.findByRole('checkbox', { name: 'Passage comparisons' }),
    )
  },
}

export const ComparisonImport: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <main className={studyShell}>
      <div className="mx-auto max-w-xl p-4">
        <ComparisonPreview comparison={comparison} heading={null} />
      </div>
    </main>
  ),
}

export const ComparisonEvidence: Story = {
  parameters: { layout: 'padded' },
  render: () => (
    <div className="mx-auto max-w-xl rounded-ui-card border border-ui-border bg-ui-surface p-4 font-ui-body text-ui-foreground">
      <ComparisonAnswer comparison={comparison} />
    </div>
  ),
}

function getExampleReview(id: string, rating: StudyReview['rating']) {
  const schedule = getReviewSchedule([{ id, rating, ratedOn: '2026-12-29' }])

  return { rating, dueOn: schedule?.dueOn }
}

export const PagePractice: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <ReaderExample
      page={9}
      questions={buildExampleQuestions(buildPageExamples())}
    />
  ),
}

export const OneAtATime: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => <PracticeExample />,
}

function buildExampleQuestions(examples: ReturnType<typeof buildPageExamples>) {
  return examples.map((example) => ({
    ...example,
    id: crypto.randomUUID(),
    word: null,
    edition: null,
    page: null,
    surah: null,
    aayah: null,
  }))
}

function PracticeExample() {
  const source = createQulSource(import.meta.env.STORYBOOK_QUL_ASSETS)
  const questions = buildExampleQuestions([
    buildReadingExample(),
    buildExplanationExample(),
  ])

  return (
    <div
      className={`${studyShell} mx-auto box-border max-w-xl p-4 **:box-border`}
    >
      <ProtectedPage
        questions={questions}
        number={9}
        source={source}
        onRate={(_id, session, rating) => getExampleReview(session, rating)}
      />
    </div>
  )
}

export const ReadingComparison: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => {
    const source = createQulSource(import.meta.env.STORYBOOK_QUL_ASSETS)
    const question = buildReadingExample()

    return (
      <div
        className={`${studyShell} mx-auto box-border max-w-xl p-4 **:box-border`}
      >
        <ComparisonCue
          question={question}
          onRate={getExampleReview}
          comparison={question.capture_details.comparison}
          origins={['2:58']}
          page={9}
          source={source}
        />

        <MushafPage number={9} source={source} />
      </div>
    )
  },
}

function WordStudyExample() {
  const reading = useReadingControls('Quran Questions & Recall')
  const [page, setPage] = useState(9)
  const [question] = useState(() => ({
    ...buildReadingExample(),
    id: crypto.randomUUID(),
    word: null,
    edition: null,
    page: null,
    surah: null,
    aayah: null,
  }))

  return (
    <main className={studyShell}>
      <StudyPage
        reading={reading}
        number={page}
        questions={[question]}
        assetBaseUrl={import.meta.env.STORYBOOK_QUL_ASSETS}
        onPageChange={setPage}
      />
    </main>
  )
}

export const WordStudy: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => <WordStudyExample />,
}

function ReaderExample({
  page,
  questions,
}: {
  readonly page: number
  readonly questions: readonly StudyQuestion[]
}) {
  const reading = useReadingControls('Quran Questions & Recall')
  const [source] = useState(() =>
    createQulSource(import.meta.env.STORYBOOK_QUL_ASSETS),
  )
  const mushaf = useStudyMushaf(page, () => {}, undefined, source)
  const editor = useQuestionDraft({
    mushaf,
    questions,
    lifetime: useRef(null),
    comparison: undefined,
    setComparison: () => {},
    onStartDraft: () => {},
    onExpired: () => {},
    reload: async () => [],
    client: {
      save: async () => {
        throw new Error('Question saving is unavailable in Storybook.')
      },
    },
  })

  return (
    <main className={studyShell}>
      <div className="mx-auto max-w-xl px-4">
        <StudyReader
          accountId="storybook"
          visible
          reading={reading}
          mushaf={mushaf}
          questions={questions}
          editor={editor}
          renderNotes={() => null}
          readingNote={false}
        />
      </div>
    </main>
  )
}

export const MistakeHistory: Story = {
  parameters: { layout: 'fullscreen' },
  beforeEach: async () => {
    const source = createQulSource(import.meta.env.STORYBOOK_QUL_ASSETS)
    const page = await source.load(1, new AbortController().signal, false)
    const word = getReferencedWords(page).find(({ ref }) => ref === '1:3:2')

    if (!word) throw new Error('Missing word 1:3:2 on page 1')

    const items = ['2026-12-20', '2026-12-21'].map((date) =>
      observation.parse({
        id: crypto.randomUUID(),
        page: page.number,
        edition: source.edition,
        word: word.ref,
        text: word.text,
        date,
        kind: 'Forgotten word',
        explanation: '',
      }),
    )

    const key = 'study-mistakes:storybook'
    localStorage.setItem(key, JSON.stringify(items))

    return () => localStorage.removeItem(key)
  },
  render: () => <ReaderExample page={1} questions={[]} />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole('button', { name: 'Page menu' }),
    )
    const body = within(canvasElement.ownerDocument.body)
    await userEvent.click(
      await body.findByRole('button', { name: 'Mistake history' }),
    )
    await userEvent.click(
      await canvas.findByRole('button', { name: /Forgotten word.*1:3:2/ }),
    )
  },
}

export const SignedOut: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <QuranQuestionsRecallPage
      getAccessToken={undefined}
      assetBaseUrl={import.meta.env.STORYBOOK_QUL_ASSETS}
    />
  ),
}
