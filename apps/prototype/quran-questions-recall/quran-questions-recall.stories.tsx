import type { Meta, StoryObj } from '@storybook/react-vite'
import QuranQuestionsRecallPage, {
  studyShellClassName,
} from './quran-questions-recall-page'
import { StudyMemoryMap } from './study-memory-map'
import { StudyQuestionList } from './study-question-list'
import { ComparisonAnswer, ComparisonPreview } from './comparison-answer'
import {
  buildExplanationExample,
  buildReadingExample,
  comparison,
} from './test-utils/saved-comparison'
import { ProtectedPage } from './mushaf/protected-page'
import { buildOccurrencesExample } from './test-utils/saved-occurrences'
import { buildSequenceExample } from './test-utils/saved-sequence'
import { ReadingComparison as ComparisonCue } from './mushaf/reading-comparison'
import { createQulSource } from '../src/features/mushaf/mushaf-pages'
import { MushafPage } from '../src/features/mushaf/mushaf-page'

const meta = {
  title: 'Prototypes/Quran Questions & Recall',
  id: 'quran-questions-recall',
  component: StudyQuestionList,
  tags: ['autodocs'],
  args: {
    library: true,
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
    <div className={`${studyShellClassName} mx-auto max-w-xl p-4`}>
      <StudyMemoryMap
        accountId="storybook"
        question={mapQuestion}
        onOpen={() => {}}
      />
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByText('Memorisation map'))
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
        onRate={() => {}}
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
        onRate={() => {}}
      />
    </div>
  ),
}

export const ComparisonImport: Story = {
  parameters: { layout: 'padded' },
  render: () => (
    <div className="mx-auto max-w-xl rounded-ui-card border border-ui-border bg-ui-surface p-4 font-ui-body text-ui-foreground">
      <ComparisonPreview comparison={comparison} heading={null} />
    </div>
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

export const OneAtATime: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => {
    const source = createQulSource(import.meta.env.STORYBOOK_QUL_ASSETS)
    const questions = [buildReadingExample(), buildExplanationExample()].map(
      (example) => ({
        ...example,
        id: crypto.randomUUID(),
        word: null,
        edition: null,
        page: null,
        surah: null,
        aayah: null,
      }),
    )

    return (
      <div className="mx-auto box-border max-w-xl p-4 **:box-border">
        <ProtectedPage
          questions={questions}
          number={9}
          source={source}
          onRate={() => {}}
        />
      </div>
    )
  },
}

export const ReadingComparison: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => {
    const source = createQulSource(import.meta.env.STORYBOOK_QUL_ASSETS)
    const question = buildReadingExample()

    return (
      <div className="mx-auto box-border max-w-xl p-4 **:box-border">
        <ComparisonCue
          question={question}
          onRecalled={() => {}}
          comparison={question.capture_details.comparison}
          origin="2:58"
          page={9}
          source={source}
        />

        <MushafPage number={9} source={source} />
      </div>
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
