import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '../src/test-server'
import { buildQuestion } from './test-utils/study-recall-testing'
import { mockUnavailableStudyPage } from './test-utils/saved-questions'
import {
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import {
  questions,
  renderQuranQuestionsRecallPage,
} from './test-utils/quran-questions-recall-testing'
import {
  questionLimit,
  questionSchema,
  type StudyQuestion,
} from '@prototype/src/features/study/study-question-client'

import type { z } from 'zod'
import type { attachedImageSchema } from '@prototype/src/features/study/study-visual-blocks'

function buildHistory(
  question = 'ما البداية؟',
  images?: readonly z.infer<typeof attachedImageSchema>[],
) {
  const turn = {
    id: 'opening',
    kind: 'Question',
    question,
    answer: 'بِسْمِ',
    references: ['1:1'],
  }

  return {
    version: 1,
    project: 'Qaf',
    conversations: [
      {
        id: 'a',
        title: 'Openings',
        edition: 'qul-1421h',
        turns: [
          {
            ...turn,
            images,
            answer:
              '## ١\\. المقارنة\n\n**بِسْمِ** urlكتاب، ص١https://qaf.ai/ar/passages/example\n\n---\n\n| كلمة | موضع |\n| --- | --- |\n| بسم | أول |\n\nالخلاصة\nimage_group{"query":["a book"]}',
          },
          {
            ...turn,
            id: 'next',
            kind: 'Follow-up',
            parentId: turn.id,
            question: 'What follows?',
          },
          {
            ...turn,
            id: 'fix',
            kind: 'Correction',
            parentId: 'next',
            question: 'Check the attribution',
          },
          { ...turn, id: 'unknown', kind: 'Review', question: 'Which answer?' },
          { ...turn, id: 'draft', references: ['1:999'], question: 'Where?' },
          { id: 'broken' },
        ],
      },
      {
        id: 'b',
        title: 'Other chat',
        turns: [{ ...turn, question: 'Unrelated question' }],
      },
    ],
  }
}

async function chooseConversations(history = buildHistory()) {
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )

  await user.click(
    await screen.findByRole('button', { name: 'Import Qaf chats' }),
  )
  await user.upload(
    screen.getByLabelText('Qaf history file'),
    buildHistoryFile(history),
  )

  return user
}

function buildHistoryFile(history: ReturnType<typeof buildHistory>) {
  return new File([JSON.stringify(history)], 'study.json', {
    type: 'application/json',
  })
}

async function previewHistory(history = buildHistory()) {
  const user = await chooseConversations(history)

  await previewOpenings(user)

  return user
}

type Learner = Awaited<ReturnType<typeof chooseConversations>>

async function previewOpenings(user: Learner) {
  await user.click(await screen.findByRole('checkbox', { name: 'Openings' }))
  await user.click(screen.getByRole('button', { name: 'Preview 6 turns' }))
}

async function reimportPair(user: Learner, history = buildHistory()) {
  await user.click(screen.getByRole('button', { name: 'Clear preview' }))
  await user.upload(
    screen.getByLabelText('Qaf history file'),
    buildHistoryFile(history),
  )
  await previewOpenings(user)
  await user.click(
    await screen.findByRole('checkbox', { name: 'Include turn 1' }),
  )
  await user.click(screen.getByRole('checkbox', { name: 'Include turn 2' }))
  await user.click(screen.getByRole('button', { name: 'Save 2 turns' }))
}

it('previews only the chosen conversations after counting their turns', async () => {
  server.use(http.get(questions, () => HttpResponse.json([])))
  const user = await chooseConversations()
  const openings = await screen.findByRole('checkbox', { name: 'Openings' })
  const other = screen.getByRole('checkbox', { name: 'Other chat' })

  expect(openings).toHaveAccessibleDescription('6 turns')
  expect(other).toHaveAccessibleDescription('1 turn')
  expect(screen.getByRole('button', { name: 'Preview 0 turns' })).toBeDisabled()
  expect(
    screen.queryByRole('button', { name: 'Paste a ChatGPT answer' }),
  ).toBeNull()

  await user.click(openings)
  await user.click(other)

  expect(screen.getByRole('button', { name: 'Preview 7 turns' })).toBeEnabled()
  expect(screen.queryByRole('checkbox', { name: /Include turn/ })).toBeNull()

  await user.click(other)
  await user.click(screen.getByRole('button', { name: 'Preview 6 turns' }))

  expect(screen.getByRole('heading', { name: 'Review turns' })).toHaveFocus()
  expect(screen.queryByRole('checkbox', { name: 'Openings' })).toBeNull()
  expect(
    await screen.findByRole('checkbox', { name: 'Include turn 1' }),
  ).toBeVisible()
  expect(screen.queryByRole('checkbox', { name: 'Include turn 4' })).toBeNull()
  expect(screen.queryByText('Other chat')).toBeNull()
  const save = screen.getByRole('button', { name: 'Save 0 turns' })
  expect(save).toBeDisabled()
  expect(save).not.toHaveAttribute('aria-disabled', 'false')

  await user.click(
    screen.getByRole('button', { name: 'Back to conversations' }),
  )

  expect(screen.getByRole('checkbox', { name: 'Openings' })).toBeChecked()
  expect(screen.getByRole('checkbox', { name: 'Other chat' })).not.toBeChecked()
})

it('describes each turn with its question, relationship and verified Arabic passage', async () => {
  server.use(http.get(questions, () => HttpResponse.json([])))

  await previewHistory()

  const followUp = await screen.findByRole('checkbox', {
    name: 'Include turn 2',
  })
  expect(followUp).toHaveAccessibleDescription(
    'What follows? Follow-up to 1 1:1 · Page 1 بِسۡمِ',
  )
  expect(
    screen.getByRole('checkbox', { name: 'Include turn 3' }),
  ).toHaveAccessibleDescription(
    'Check the attribution Correction to 2 1:1 · Page 1 بِسۡمِ',
  )
})

it('previews the selected chat with page numbers, sources, table, missing image and review states', async () => {
  server.use(http.get(questions, () => HttpResponse.json([])))

  const user = await previewHistory()

  expect(await screen.findAllByText('1:1 · Page 1')).toHaveLength(3)
  expect(
    screen.queryByText(/Original edition|QUL|1405H|1421H/i),
  ).not.toBeInTheDocument()
  expect(screen.getByText('a book')).not.toBeVisible()

  await user.click(screen.getByText('Read answer and sources for turn 1'))

  expect(
    screen.getByRole('link', { name: 'https://qaf.ai/ar/passages/example' }),
  ).toBeVisible()
  expect(screen.getByRole('cell', { name: 'أول' })).toBeVisible()
  expect(screen.getByText('Image unavailable')).toBeVisible()
  expect(screen.getByText('a book')).toBeVisible()
  expect(screen.getByText('Follow-up to 1')).toBeVisible()
  expect(screen.getByText('Correction to 2')).toBeVisible()
  expect(screen.getByText(/Manual review.*Which answer/)).toBeVisible()
  expect(screen.getByText(/Draft.*1:999/)).toBeVisible()
  expect(screen.getByText('Rejected turn 6')).toBeVisible()
  expect(screen.queryByText('Unrelated question')).not.toBeInTheDocument()
})

it('shows a formatted Arabic heading, emphasis, divider and one table before the conclusion in the preview', async () => {
  server.use(http.get(questions, () => HttpResponse.json([])))
  const user = await previewHistory()

  await user.click(
    await screen.findByText('Read answer and sources for turn 1'),
  )

  expect(screen.getByRole('heading', { name: '١. المقارنة' })).toBeVisible()
  expect(screen.getByRole('strong')).toHaveTextContent('بِسْمِ')
  expect(screen.getByRole('separator')).toBeVisible()
  expect(screen.getByRole('table')).toAppearBefore(screen.getByText(/الخلاصة/))
  expect(screen.queryByText(/\| كلمة \|/)).toBeNull()
})

it('reopens a saved Qaf comparison with a heading and a single table in the answer', async () => {
  mockUnavailableStudyPage()
  const saved = buildQuestion({
    answer: '# المقارنة\n\n| كلمة | موضع |\n| --- | --- |\n| بسم | أول |',
    capture_details: {
      summary: 'Qaf · Openings · Question · Original edition · Unknown',
      qaf_works: [],
      blocks: [
        {
          kind: 'table',
          label: 'Comparison',
          columns: ['كلمة', 'موضع'],
          rows: [['بسم', 'أول']],
        },
      ],
    },
  })

  server.use(http.get(questions, () => HttpResponse.json([saved])))

  renderQuranQuestionsRecallPage(
    `/quran-questions-recall/?question=${saved.id}`,
  )

  expect(await screen.findByRole('heading', { name: 'المقارنة' })).toBeVisible()
  expect(screen.getByText('Qaf · Openings · Question')).toBeVisible()
  expect(screen.getByRole('cell', { name: 'أول' })).toBeVisible()
  expect(screen.queryByText(/\| كلمة \|/)).toBeNull()
})

async function openQafAnswer(answer: string) {
  mockUnavailableStudyPage()
  const saved = buildQuestion({
    answer,
    capture_details: { summary: 'Qaf · مقارنة · Question', qaf_works: [] },
  })

  server.use(http.get(questions, () => HttpResponse.json([saved])))

  const { user } = renderQuranQuestionsRecallPage(
    `/quran-questions-recall/?question=${saved.id}`,
  )
  await screen.findByRole('region', { name: 'Analysis' })

  return user
}

const verses =
  '(البقرة · ٥٨)\n\n# ﴿ادْخُلُوا هَذِهِ الْقَرْيَةَ فَكُلُوا﴾\n\n---\n\n(الأعراف · ١٦١)\n\n# ﴿اسْكُنُوا هَذِهِ الْقَرْيَةَ وَكُلُوا﴾'

it('marks only differing words in both labelled excerpts and retains surrounding prose', async () => {
  await openQafAnswer(`تمهيد\n\n${verses}\n\nخاتمة`)

  const first = screen.getByRole('region', { name: 'البقرة · ٥٨' })
  const second = screen.getByRole('region', { name: 'الأعراف · ١٦١' })
  expect(first).toHaveTextContent('﴿ادْخُلُوا هَذِهِ الْقَرْيَةَ فَكُلُوا﴾')
  expect(
    within(first)
      .getAllByRole('mark')
      .map((word) => word.textContent),
  ).toEqual(['ادْخُلُوا', 'فَكُلُوا'])
  expect(
    within(second)
      .getAllByRole('mark')
      .map((word) => word.textContent),
  ).toEqual(['اسْكُنُوا', 'وَكُلُوا'])
  expect(screen.getByText('تمهيد')).toAppearBefore(first)
  expect(screen.getByText('خاتمة')).toAppearAfter(second)
})

it('reconstructs the two labelled word sequences with their connectors and explanations', async () => {
  await openQafAnswer(
    '(الأولى: التعقيب)\n\n## ادخلوا\n\n**فـ**\n\nتعقيب\n\n## كلوا\n\nالشرح الأول.\n\n---\n\n(الثانية: الجمع)\n\n## اسكنوا\n\n**و**\n\nجمع\n\n## كلوا\n\nالشرح الثاني.',
  )

  const sequence = screen.getByRole('region', { name: 'الأولى: التعقيب' })
  const conjunction = screen.getByRole('region', { name: 'الثانية: الجمع' })

  expect(sequence).toHaveTextContent(
    /ادخلوا\s*فـ\s*تعقيب\s*كلوا\s*الشرح الأول/u,
  )
  expect(conjunction).toHaveTextContent(
    /اسكنوا\s*و\s*جمع\s*كلوا\s*الشرح الثاني/u,
  )
  expect(screen.getAllByText('رسم مستعاد من نص الإجابة')).toHaveLength(2)
})

it('keeps the combined outcome and the two separate outcomes paired with their actions', async () => {
  await openQafAnswer(
    '(الأولى: جمع الجزاءين)\n\nعمل أ + عمل ب\n\nنتيجة أ + نتيجة ب\n\n---\n\n(الثانية: مقابلة الجزاء بالعمل)\n\nعمل أ\n\nنتيجة أ\n\nعمل ب\n\nنتيجة ب\n\nالخاتمة',
  )

  const combined = screen.getByRole('list', { name: 'الأولى: جمع الجزاءين' })
  const separate = screen.getByRole('list', {
    name: 'الثانية: مقابلة الجزاء بالعمل',
  })

  expect(within(combined).getByRole('listitem')).toHaveTextContent(
    'نتيجة أ + نتيجة ب',
  )
  expect(within(separate).getAllByRole('listitem')).toHaveLength(2)
  expect(within(separate).getAllByRole('listitem')[0]).toHaveTextContent(
    /عمل أ.*نتيجة أ/u,
  )
  expect(within(separate).getAllByRole('listitem')[1]).toHaveTextContent(
    /عمل ب.*نتيجة ب/u,
  )
  expect(screen.getByText('الخاتمة')).toAppearAfter(screen.getByText('نتيجة ب'))
})

it('illustrates the reported timing with the original caveat and keeps the explanation', async () => {
  await openQafAnswer(
    '## الفرق من الناحية الزمنية\n\nرسم تقريبي للدلالة الزمنية للفظين.\n\n- **ادخلوا فكلوا\\:** الأكل عقب الدخول.\n- **اسكنوا وكلوا\\:** الأكل مصاحب للسكن.',
  )

  const timeline = screen.getByRole('figure', {
    name: 'تصوير تقريبي بحسب هذه الإجابة',
  })

  expect(timeline).toHaveTextContent(
    /الدخول.*ثم الأكل.*السكن.*الأكل أثناء الإقامة/u,
  )
  expect(screen.getByText('رسم تقريبي للدلالة الزمنية للفظين.')).toBeVisible()
  expect(screen.getByText(/الأكل مصاحب للسكن/u)).toBeVisible()
})

it('scores a new word quiz from the excerpts, explains mistakes and resets on retry', async () => {
  const user = await openQafAnswer(
    `${verses}\n\n## اختبر نفسك\n\n(/ ٢)\n\n[إعادة الاختبار]`,
  )
  const quiz = within(
    screen.getByRole('region', { name: 'اختبار مولّد من نص الآيتين' }),
  )

  expect(quiz.getByText('ادْخُلُوا')).toBeVisible()
  await user.click(quiz.getByRole('button', { name: 'الأعراف · ١٦١' }))

  expect(quiz.getByRole('status')).toHaveTextContent(
    'الصواب في المقطع المعروض: البقرة · ٥٨',
  )
  await user.click(quiz.getByRole('button', { name: 'التالي' }))

  expect(quiz.getByText('اسْكُنُوا')).toBeVisible()
  await user.click(quiz.getByRole('button', { name: 'الأعراف · ١٦١' }))

  expect(quiz.getByRole('status')).toHaveTextContent('إجابة صحيحة')
  expect(quiz.getByRole('status')).toHaveTextContent('النتيجة ١ من ٢')
  await user.click(quiz.getByRole('button', { name: 'إعادة الاختبار' }))

  expect(quiz.getByText('ادْخُلُوا')).toBeVisible()
  expect(quiz.getByRole('status')).toBeEmptyDOMElement()
  expect(quiz.getByRole('button', { name: 'البقرة · ٥٨' })).toBeEnabled()
})

it('marks phrases that trade places but keeps them out of the word quiz', async () => {
  const swapped =
    '(أ: ١)\n\n# ﴿قبل قول حطة دخول الباب بعد﴾\n\n---\n\n(ب: ٢)\n\n# ﴿قبل دخول الباب قول حطة بعد﴾'
  await openQafAnswer(
    `${swapped}\n\n## اختبر نفسك\n\n(/ ٥)\n\n[إعادة الاختبار]`,
  )

  const first = screen.getByRole('region', { name: 'أ: ١' })
  expect(
    within(first)
      .getAllByRole('mark')
      .map((word) => word.textContent),
  ).toEqual(['قول', 'حطة', 'دخول', 'الباب'])
  expect(screen.getByText('تعذّر استعادة أسئلة الاختبار الأصلي.')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'ب: ٢' })).toBeNull()
})

it('links the numbered citation beside the Arabic text to its supplied Qaf passage', async () => {
  server.use(http.get(questions, () => HttpResponse.json([])))
  const user = await previewHistory()

  await user.click(
    await screen.findByText('Read answer and sources for turn 1'),
  )

  expect(screen.getByRole('link', { name: 'المصدر 1' })).toHaveAttribute(
    'href',
    'https://qaf.ai/ar/passages/example',
  )
})

it('explains an empty quiz placeholder without guessing questions from unrelated prose', async () => {
  await openQafAnswer(
    'مقدمة\n\n## اختبر نفسك\n\n(/ ٥)\n\n[إعادة الاختبار]\n\nالمراجع',
  )

  expect(screen.getByText('تعذّر استعادة أسئلة الاختبار الأصلي.')).toBeVisible()
  expect(screen.queryByText('(/ ٥)')).toBeNull()
  expect(screen.getByText('المراجع')).toBeVisible()
})

it('leaves a correction that rejects the timing interpretation as prose', async () => {
  await openQafAnswer(
    '## الفرق من الناحية الزمنية\n\nلا يلزم أن يكون الأكل عقب الدخول، ولا يصح الجزم بأن الأكل مصاحب للسكن.',
  )

  expect(screen.getByText(/لا يلزم أن يكون/u)).toBeVisible()
  expect(
    screen.queryByRole('figure', { name: 'تصوير تقريبي بحسب هذه الإجابة' }),
  ).toBeNull()
})

it('uses the actions from another timing comparison in its timeline', async () => {
  await openQafAnswer(
    '## الفرق من الناحية الزمنية\n\n- **وصل فقرأ:** القراءة عقب الوصول.\n- **جلس وقرأ:** القراءة مصاحبة للجلوس.',
  )

  const timeline = screen.getByRole('figure', {
    name: 'تصوير تقريبي بحسب هذه الإجابة',
  })
  expect(timeline).toHaveTextContent(
    /الوصول.*ثم القراءة.*الجلوس.*القراءة أثناء الجلوس/u,
  )
})

it('clears the selected history and returns focus to the file picker', async () => {
  server.use(http.get(questions, () => HttpResponse.json([])))

  const user = await previewHistory()
  await user.click(
    await screen.findByRole('checkbox', { name: 'Include turn 1' }),
  )

  await user.click(screen.getByRole('button', { name: 'Clear preview' }))

  expect(screen.getByLabelText('Qaf history file')).toHaveFocus()
  expect(screen.getByLabelText('Qaf history file')).toHaveValue('')
  expect(screen.queryByText('Openings')).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: /Save \d+ turns?/ }),
  ).not.toBeInTheDocument()
})

function mockSavedTurns(initial: readonly StudyQuestion[] = []) {
  const saved = [...initial]
  server.use(
    http.get(questions, () => HttpResponse.json(saved)),
    http.post(questions, async ({ request }) => {
      const row = questionSchema.parse(await request.json())
      saved.push(row)

      return HttpResponse.json([row], { status: 201 })
    }),
  )

  return saved
}

async function getImportTotals() {
  const results = await screen.findByRole('region', { name: 'Import results' })

  return within(results).getByRole('status')
}

it('opens just the imported questions and returns to the full Library after clearing', async () => {
  const earlier = buildQuestion()
  mockSavedTurns([earlier])
  const user = await previewHistory()

  await user.click(
    await screen.findByRole('checkbox', { name: 'Include turn 1' }),
  )
  await user.click(screen.getByRole('button', { name: 'Save 1 turn' }))
  await user.click(
    await screen.findByRole('button', { name: 'View saved questions' }),
  )

  const imported = screen.getByRole('link', { name: 'ما البداية؟' })
  expect(imported).toBeVisible()
  expect(screen.queryByRole('link', { name: earlier.question })).toBeNull()

  await user.click(imported)
  await user.click(
    await screen.findByRole('button', { name: 'Close question' }),
  )

  expect(imported).toHaveFocus()

  await user.click(screen.getByRole('button', { name: 'Clear preview' }))
  await user.click(screen.getByRole('button', { name: 'Cancel import' }))

  expect(
    await screen.findByRole('link', { name: earlier.question }),
  ).toBeVisible()
  expect(screen.getByRole('link', { name: 'ما البداية؟' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Import Qaf chats' })).toHaveFocus()
})

it('previews a supplied screenshot and saves it with the confirmed turn', async () => {
  const image: z.infer<typeof attachedImageSchema> = {
    kind: 'image',
    label: 'لقطة شاشة',
    description: 'مقارنة الآيتين',
    attachment: 'data:image/jpeg;base64,/9j/2Q==',
  }

  const saved = mockSavedTurns()
  const user = await previewHistory(buildHistory(undefined, [image]))

  await user.click(
    await screen.findByText('Read answer and sources for turn 1'),
  )

  const screenshot = screen.getByRole('img', { name: image.description })
  expect(screenshot).toBeVisible()
  expect(screenshot).toHaveAttribute('src', image.attachment)

  await user.click(screen.getByRole('checkbox', { name: 'Include turn 1' }))
  await user.click(screen.getByRole('button', { name: 'Save 1 turn' }))

  expect(await getImportTotals()).toHaveTextContent(
    /Saved\s*1\s*Updated\s*0\s*Skipped\s*0\s*Failed\s*0$/,
  )
  expect(saved[0]?.capture_details?.blocks).toContainEqual(image)
})

it('reports a saved turn as updated only when it gains a screenshot, then skips it on repeat', async () => {
  const image: z.infer<typeof attachedImageSchema> = {
    kind: 'image',
    label: 'لقطة',
    description: 'المقارنة',
    attachment: 'data:image/png;base64,AAAA',
  }

  const append = new URL(
    'rpc/prototype_quran_questions_recall__append_qaf_images',
    questions,
  ).href
  const requests: unknown[] = []
  const turns: string[] = []
  server.use(
    http.get(questions, () => HttpResponse.json([])),
    http.post(questions, async ({ request }) => {
      turns.push(questionSchema.parse(await request.json()).id)

      return HttpResponse.json([])
    }),
    http.post(append, async ({ request }) => {
      requests.push(await request.json())

      return HttpResponse.json(requests.length === 1)
    }),
  )

  const user = await previewHistory(buildHistory(undefined, [image]))
  await user.click(
    await screen.findByRole('checkbox', { name: 'Include turn 1' }),
  )
  await user.click(screen.getByRole('checkbox', { name: 'Include turn 2' }))

  await user.click(screen.getByRole('button', { name: 'Save 2 turns' }))

  expect(await getImportTotals()).toHaveTextContent(
    /Saved\s*0\s*Updated\s*1\s*Skipped\s*1\s*Failed\s*0$/,
  )

  await reimportPair(user, buildHistory(undefined, [image]))

  expect(await getImportTotals()).toHaveTextContent(
    /Saved\s*0\s*Updated\s*0\s*Skipped\s*2\s*Failed\s*0$/,
  )
  const update = { turn_id: turns[0], images: [image] }
  expect(requests).toEqual([update, update])
})

it('saves only confirmed turns with their source and parent, then skips them on repeat', async () => {
  const saved = new Map<string, StudyQuestion>()
  server.use(
    http.get(questions, () => HttpResponse.json([...saved.values()])),
    http.post(questions, async ({ request }) => {
      const row = questionSchema.parse(await request.json())
      const prefer = request.headers.get('prefer')

      if (
        !prefer?.includes('resolution=ignore-duplicates') ||
        !prefer.includes('return=representation')
      )
        return HttpResponse.error()
      if (saved.has(row.id)) return HttpResponse.json([])

      saved.set(row.id, row)

      return HttpResponse.json([row], { status: 201 })
    }),
  )

  const user = await previewHistory()

  await user.click(
    await screen.findByRole('checkbox', { name: 'Include turn 2' }),
  )
  await user.click(screen.getByRole('checkbox', { name: 'Include turn 1' }))
  await user.click(screen.getByRole('button', { name: 'Save 2 turns' }))

  expect(await getImportTotals()).toHaveTextContent(
    /Saved\s*2\s*Updated\s*0\s*Skipped\s*0\s*Failed\s*0$/,
  )
  const [first, second] = [...saved.values()]

  expect(first).toMatchObject({
    question: 'ما البداية؟',
    capture_details: {
      summary: expect.stringContaining('Openings'),
      blocks: [{ kind: 'table' }, { kind: 'image' }],
    },
    answer_support: {
      sources: [{ kind: 'web', url: 'https://qaf.ai/ar/passages/example' }],
    },
    passages: [
      { surah: 1, start: 1, location: { page: 1, edition: 'qul-1405h' } },
    ],
  })
  expect(first?.capture_details?.summary).not.toMatch(
    /edition|QUL|1405H|1421H/i,
  )
  expect(second).toMatchObject({
    question: 'What follows?',
    parent_id: first?.id,
  })

  await user.click(screen.getByRole('button', { name: 'View saved questions' }))

  expect(
    await screen.findByRole('link', { name: 'What follows?' }),
  ).toBeVisible()

  await reimportPair(user)

  expect(await getImportTotals()).toHaveTextContent(
    /Saved\s*0\s*Updated\s*0\s*Skipped\s*2\s*Failed\s*0$/,
  )
  expect(saved.size).toBe(2)
})

it('keeps the full Arabic prompt in the saved note when the question exceeds the title limit', async () => {
  const longPrompt = `${'س'.repeat(questionLimit)}؟`
  const history = buildHistory(longPrompt)
  const saved = mockSavedTurns()

  const user = await previewHistory(history)

  await user.click(
    await screen.findByRole('checkbox', { name: 'Include turn 1' }),
  )
  await user.click(screen.getByRole('button', { name: 'Save 1 turn' }))

  await user.click(
    await screen.findByRole('button', { name: 'View saved questions' }),
  )

  expect(await screen.findByRole('link', { name: 'Openings' })).toBeVisible()
  expect(saved[0]?.personal_note).toBe(longPrompt)
})

it('keeps the citation label beside its source number and saves the correction as a linked answer', async () => {
  const saved: StudyQuestion[] = []
  server.use(
    http.get(questions, () => HttpResponse.json(saved)),
    http.post(questions, async ({ request }) => {
      const row = questionSchema.parse(await request.json())
      saved.push(row)

      return HttpResponse.json([row], { status: 201 })
    }),
  )

  const user = await previewHistory()

  await user.click(
    await screen.findByRole('checkbox', { name: 'Include turn 1' }),
  )
  await user.click(screen.getByRole('checkbox', { name: 'Include turn 2' }))
  await user.click(screen.getByRole('checkbox', { name: 'Include turn 3' }))
  await user.click(screen.getByRole('button', { name: 'Save 3 turns' }))

  expect(await getImportTotals()).toHaveTextContent(
    /Saved\s*3\s*Updated\s*0\s*Skipped\s*0\s*Failed\s*0$/,
  )
  expect(saved[0]?.answer).toContain('كتاب، ص١ [1]')
  expect(saved[0]?.capture_details?.qaf_works).toEqual(['كتاب، ص١'])
  expect(saved[2]?.parent_id).toBe(saved[1]?.id)
  expect(saved[2]?.capture_details?.summary).toContain('Correction to 2')
})

it('retries only the failed follow-up and counts both saved turns', async () => {
  const attempts: string[] = []
  const saved: StudyQuestion[] = []
  server.use(
    http.get(questions, () => HttpResponse.json(saved)),
    http.post(questions, async ({ request }) => {
      const row = questionSchema.parse(await request.json())
      attempts.push(row.id)

      if (row.parent_id && attempts.length === 2)
        return new HttpResponse(null, { status: 503 })

      saved.push(row)

      return HttpResponse.json([row], { status: 201 })
    }),
  )

  const user = await previewHistory()

  await user.click(
    await screen.findByRole('checkbox', { name: 'Include turn 1' }),
  )
  expect(screen.getByRole('button', { name: 'Save 1 turn' })).toBeEnabled()

  await user.click(screen.getByRole('checkbox', { name: 'Include turn 2' }))
  await user.click(screen.getByRole('button', { name: 'Save 2 turns' }))

  const results = await screen.findByRole('heading', { name: 'Import results' })
  expect(results).toHaveFocus()
  expect(screen.getByRole('status')).toHaveTextContent(
    /Saved\s*1\s*Updated\s*0\s*Skipped\s*0\s*Failed\s*1/,
  )
  expect(screen.getByText(/Openings · Turn 2/)).toBeVisible()
  expect(screen.queryByRole('checkbox', { name: 'Include turn 1' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Save 2 turns' })).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Retry failed turns' }))

  expect(await getImportTotals()).toHaveTextContent(
    /Saved\s*2\s*Updated\s*0\s*Skipped\s*0\s*Failed\s*0$/,
  )
  expect(screen.getByRole('heading', { name: 'Import results' })).toHaveFocus()
  expect(
    screen.queryByRole('button', { name: 'Retry failed turns' }),
  ).toBeNull()
  expect(saved.map((row) => row.question)).toEqual([
    'ما البداية؟',
    'What follows?',
  ])
  expect(attempts).toEqual([saved[0]?.id, saved[1]?.id, saved[1]?.id])
})
