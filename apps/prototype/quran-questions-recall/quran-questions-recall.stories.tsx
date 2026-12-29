import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import QuranQuestionsRecallPage, {
  studyShellClassName,
} from './quran-questions-recall-page'
import { StudyPage } from './mushaf/study-page'
import { useReadingControls } from '../src/features/mushaf/reading-controls'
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
    <main className={studyShellClassName}>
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

export const SignedOut: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <QuranQuestionsRecallPage
      getAccessToken={undefined}
      assetBaseUrl={import.meta.env.STORYBOOK_QUL_ASSETS}
    />
  ),
}
