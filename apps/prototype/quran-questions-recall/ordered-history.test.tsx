import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '../src/test-server'
import {
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import {
  questionSchema,
  type StudyQuestion,
} from '@prototype/src/features/study/study-question-client'
import {
  questions,
  renderQuranQuestionsRecallPage,
} from './test-utils/quran-questions-recall-testing'
import { openRecall } from './test-utils/study-recall-testing'
import sample from './test-utils/qaf-v2.json'

async function preview(chat: string, history: unknown = sample) {
  mockPageFontAndGetRegistry()
  const saved: StudyQuestion[] = []

  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(questions, () => HttpResponse.json(saved)),
    http.post(questions, async ({ request }) => {
      const row = questionSchema.parse(await request.json())
      saved.push(row)

      return HttpResponse.json([row], { status: 201 })
    }),
  )

  const page = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )
  const file = new File([JSON.stringify(history)], 'history.json', {
    type: 'application/json',
  })

  await page.user.click(await screen.findByText('Import Qaf chats'))
  await page.user.upload(screen.getByLabelText('Qaf history file'), file)
  await page.user.click(await screen.findByRole('checkbox', { name: chat }))
  await page.user.click(
    screen.getByRole('button', { name: /^Preview \d+ turns?$/ }),
  )
  await page.user.click(
    await screen.findByText('Read answer and sources for turn 1'),
  )

  return page
}

it('keeps the timeline between repeated headings in preview, saved answer and recall', async () => {
  const { user, unmount } = await preview('ترتيب القراءة')

  async function checkOrder() {
    const answer = within(
      await screen.findByRole('article', { name: 'الإجابة' }),
    )
    const headings = answer.getAllByRole('heading', { name: 'لنتأمّل' })
    const timeline = answer.getByRole('list', { name: 'خطوات القارئ' })

    expect(headings).toHaveLength(2)
    expect(headings[0]).toAppearBefore(timeline)
    expect(
      within(timeline)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['١أقرأ', '٢أتذكّر'])
    expect(answer.queryByText('محتوى أصلي')).toBeNull()
    expect(answer.getByText('جدول أصلي')).toBeVisible()
    expect(headings[1]).toAppearAfter(timeline)
    expect(headings[1]).toAppearBefore(answer.getByRole('table'))
    expect(answer.getByRole('cell', { name: 'بِسْمِ' })).toBeVisible()
  }

  await checkOrder()
  await user.click(screen.getByRole('checkbox', { name: 'Include turn 1' }))
  await user.click(screen.getByRole('button', { name: 'Save 1 turn' }))
  await screen.findByRole('heading', { name: 'Import results' })
  await user.click(screen.getByRole('button', { name: 'View saved questions' }))
  await user.click(
    await screen.findByRole('link', { name: 'كيف أراجع البداية؟' }),
  )
  await checkOrder()
  unmount()

  const recall = openRecall()
  await recall.user.click(
    await screen.findByRole('button', { name: 'Start recall' }),
  )
  expect(screen.queryByRole('article', { name: 'الإجابة' })).toBeNull()
  await recall.user.click(screen.getByRole('button', { name: 'Reveal answer' }))
  await checkOrder()
})

it('shows a table before the labelled relationship and cited quotation through recall, with the original available', async () => {
  const { user, unmount } = await preview('خريطة البطاقات')

  async function checkOrder() {
    const answer = within(
      await screen.findByRole('article', { name: 'الإجابة' }),
    )
    const headings = answer.getAllByRole('heading', { name: 'مسار آخر' })
    const graph = answer.getByRole('figure', { name: 'العلاقة' })
    const quote = answer.getByRole('blockquote')

    expect(headings[0]).toAppearAfter(answer.getByRole('table'))
    expect(headings[0]).toAppearBefore(graph)
    expect(graph).toHaveTextContent(/البطاقة أ.*تشير إلى.*المثال ب/u)
    expect(headings[1]).toAppearAfter(graph)
    expect(headings[1]).toAppearBefore(quote)
    expect(quote).toHaveTextContent(/اِقْرَأْ.*دليل تجريبي/u)
    expect(
      within(quote).getByRole('link', { name: 'دليل تجريبي' }),
    ).toHaveAttribute('href', 'https://example.org/guide#one')
    expect(answer.getByText('رسم مستعاد')).toBeVisible()
    expect(answer.getByText('نص أصلي')).toBeVisible()
  }

  await checkOrder()
  await user.click(screen.getByRole('checkbox', { name: 'Include turn 1' }))
  await user.click(screen.getByRole('button', { name: 'Save 1 turn' }))
  await screen.findByRole('heading', { name: 'Import results' })
  await user.click(screen.getByRole('button', { name: 'View saved questions' }))
  await user.click(
    await screen.findByRole('link', { name: 'ما صلة البطاقة بالمثال؟' }),
  )
  await checkOrder()
  await user.click(screen.getByText('عرض النص الأصلي'))
  expect(screen.getByText('البطاقة أ تشير إلى المثال ب')).toBeVisible()
  expect(screen.queryByText(/## مسار آخر/u)).toBeNull()
  expect(screen.queryByText(/\|بطاقة\|مثال\|/u)).toBeNull()
  expect(screen.getAllByRole('cell', { name: 'ب' })).toHaveLength(2)
  unmount()

  const recall = openRecall()
  await recall.user.click(
    await screen.findByRole('button', { name: 'Start recall' }),
  )
  await recall.user.click(screen.getByRole('button', { name: 'Reveal answer' }))
  await checkOrder()
})

function buildBatch(blocks: readonly unknown[]) {
  return {
    version: 2,
    project: 'Qaf',
    conversations: [
      {
        id: 'c',
        title: 'تجربة',
        turns: [
          {
            id: 'one',
            question: 'سؤال',
            kind: 'Question',
            references: ['1:1'],
            answer: 'النص الكامل',
            blocks,
          },
        ],
      },
    ],
  }
}

it('keeps readable gaps in sequence, flags absent evidence and makes only supplied safe citations clickable', async () => {
  const original = { origin: 'original' }
  const history = buildBatch([
    {
      ...original,
      kind: 'text',
      text: '**بِسْمِ** [المثال](https://example.org/a#b) [مجهول](javascript:alert)',
    },
    {
      ...original,
      kind: 'graph',
      nodes: [],
      edges: [],
      fallback: 'علاقة غير واضحة',
    },
    { ...original, kind: 'image', label: 'صورة', description: 'رسم تقريبي' },
    { ...original, kind: 'script', fallback: '<script>test()</script>' },
    { ...original, kind: 'quote', text: 'قول بلا نسبة' },
    { ...original, kind: 'text', text: 'الخاتمة' },
  ])

  await preview('تجربة', history)

  const answer = within(screen.getByRole('article', { name: 'الإجابة' }))
  const first = answer.getByRole('strong')
  const gap = answer.getByText('علاقة غير واضحة')
  const script = answer.getByText('<script>test()</script>')

  expect(first).toHaveTextContent('بِسْمِ')
  expect(answer.getByRole('link')).toHaveAttribute(
    'href',
    'https://example.org/a#b',
  )
  expect(answer.getByText(/رابط غير مؤكد/u)).toBeVisible()
  expect(first).toAppearBefore(gap)
  expect(gap).toAppearBefore(answer.getByText('رسم تقريبي'))
  expect(answer.getByText('المرفق مفقود')).toBeVisible()
  expect(answer.getAllByText('تعذّر عرض هذا الجزء')).toHaveLength(2)
  expect(script).toAppearBefore(answer.getByText('قول بلا نسبة'))
  expect(answer.getByText('المصدر غير متاح')).toBeVisible()
  expect(answer.getByText('الخاتمة')).toAppearAfter(script)
})

it('scores supplied questions with their own choices and resets a labelled replacement on keyboard retry', async () => {
  const questions = [
    { prompt: 'أي بطاقة؟', choices: ['ألف', 'باء'], answer: 'باء' },
    { prompt: 'ما لونها؟', choices: ['أزرق', 'أخضر'], answer: 'أزرق' },
  ]
  const { user } = await preview(
    'تجربة',
    buildBatch([
      { kind: 'quiz', origin: 'original', questions },
      {
        kind: 'quiz',
        origin: 'generated',
        questions: [
          { prompt: 'ما الأول؟', choices: ['واحد', 'اثنان'], answer: 'واحد' },
        ],
      },
    ]),
  )

  const quiz = within(screen.getByRole('region', { name: 'الاختبار الأصلي' }))
  expect(quiz.getByText('أي بطاقة؟')).toBeVisible()
  await user.click(quiz.getByRole('button', { name: 'ألف' }))
  expect(quiz.getByRole('status')).toHaveTextContent('الإجابة الصحيحة: باء')
  await user.click(quiz.getByRole('button', { name: 'التالي' }))
  expect(quiz.getByText('ما لونها؟')).toBeVisible()
  await user.click(quiz.getByRole('button', { name: 'أزرق' }))
  expect(quiz.getByRole('status')).toHaveTextContent(
    'إجابة صحيحة · النتيجة ١ من ٢',
  )

  const replacement = within(
    screen.getByRole('region', { name: 'تمرين بديل مولّد' }),
  )
  await user.click(replacement.getByRole('button', { name: 'واحد' }))
  expect(replacement.getByRole('status')).toHaveTextContent('النتيجة ١ من ١')
  await user.tab()
  await user.tab()
  expect(
    replacement.getByRole('button', { name: 'إعادة الاختبار' }),
  ).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(replacement.getByRole('status')).toBeEmptyDOMElement()
  expect(replacement.getByText('ما الأول؟')).toHaveFocus()
})

it('keeps the correction linked without presenting generated teaching material or claiming consultation', async () => {
  const base = {
    kind: 'Question',
    id: 'first',
    question: 'الأصل',
    answer: 'نص',
    references: ['1:1'],
    blocks: [{ kind: 'text', text: 'نص', origin: 'original' }],
  }
  const correction = {
    ...base,
    kind: 'Correction',
    id: 'second',
    parentId: 'first',
    question: 'تصحيح',
    answer: 'النسبة غير ثابتة',
    blocks: [
      { kind: 'text', text: 'النسبة غير ثابتة', origin: 'original' },
      {
        kind: 'quiz',
        origin: 'generated',
        questions: [{ prompt: 'أي كتاب؟', choices: ['أ', 'ب'], answer: 'أ' }],
      },
    ],
  }
  const history = {
    version: 2,
    project: 'Qaf',
    conversations: [{ id: 'c', title: 'تجربة', turns: [base, correction] }],
  }

  const { user } = await preview('تجربة', history)
  await user.click(screen.getByText('Read answer and sources for turn 2'))

  expect(screen.getByText('Correction to 1')).toBeVisible()
  expect(screen.getByText('تعذّر عرض هذا الجزء')).toBeVisible()
  expect(screen.queryByText('أي كتاب؟')).toBeNull()
  await user.click(screen.getByRole('checkbox', { name: 'Include turn 1' }))
  await user.click(screen.getByRole('checkbox', { name: 'Include turn 2' }))
  await user.click(screen.getByRole('button', { name: 'Save 2 turns' }))
  await screen.findByRole('heading', { name: 'Import results' })
  await user.click(screen.getByRole('button', { name: 'View saved questions' }))
  await user.click(await screen.findByRole('link', { name: 'تصحيح' }))

  expect(await screen.findByText(/No Qaf/u)).toBeVisible()
  expect(screen.queryByText('أي كتاب؟')).toBeNull()
})

it('distinguishes original steps, reconstructed timing and generated text and keeps the supplied book link unchecked', async () => {
  const { user } = await preview(
    'تجربة',
    buildBatch([
      {
        kind: 'diagram',
        origin: 'original',
        label: 'المسار',
        steps: ['الأول', 'الثاني'],
      },
      {
        kind: 'timeline',
        origin: 'reconstructed',
        label: 'الزمن',
        steps: ['صباحًا', 'مساءً'],
      },
      { kind: 'text', origin: 'generated', text: 'اقتراح للمراجعة' },
      {
        kind: 'quote',
        origin: 'original',
        attribution: 'مثال',
        url: 'https://qaf.ai/ar/passages/example',
        text: 'النص',
      },
    ]),
  )

  expect(screen.getByText('رسم أصلي')).toBeVisible()
  expect(screen.getByText('تسلسل زمني مستعاد')).toBeVisible()
  expect(screen.getByText('محتوى مولّد')).toBeVisible()
  expect(screen.getByRole('list', { name: 'المسار' })).toHaveTextContent(
    /الأول.*الثاني/u,
  )
  await user.click(screen.getByRole('checkbox', { name: 'Include turn 1' }))
  await user.click(screen.getByRole('button', { name: 'Save 1 turn' }))
  await screen.findByRole('heading', { name: 'Import results' })
  await user.click(screen.getByRole('button', { name: 'View saved questions' }))
  await user.click(await screen.findByRole('link', { name: 'سؤال' }))

  expect(await screen.findByText('No Qaf works reported')).toBeVisible()
  expect(
    screen.getByRole('link', { name: 'https://qaf.ai/ar/passages/example' }),
  ).toBeVisible()
  expect(screen.getByText(/Unchecked/u)).toBeVisible()
})

it('shows the saved revision with access to the unchanged imported source', async () => {
  mockPageFontAndGetRegistry()
  const id = crypto.randomUUID()
  const saved = {
    id,
    question: 'سؤال',
    answer: 'النص المصحح',
    page: null,
    edition: null,
    surah: null,
    aayah: null,
    word: null,
    capture_details: {
      summary: 'Qaf · تجربة',
      qaf_works: [],
      qaf_layout: {
        original: 'النص السابق',
        answerId: 'a',
        conversationId: 'b',
        blocks: [{ kind: 'heading', text: 'عنوان قديم', origin: 'original' }],
      },
    },
  }

  server.use(http.get(questions, () => HttpResponse.json([saved])))

  const { user } = renderQuranQuestionsRecallPage(
    `/quran-questions-recall/?question=${id}`,
  )

  expect(await screen.findByText('النص المصحح')).toBeVisible()
  expect(screen.queryByRole('heading', { name: 'عنوان قديم' })).toBeNull()
  await user.click(screen.getByText('عرض النص الأصلي'))
  expect(screen.getByText('النص السابق')).toBeVisible()
})

it('rejects another project and names both accepted Qaf file versions', async () => {
  server.use(http.get(questions, () => HttpResponse.json([])))
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )
  const file = new File(
    [JSON.stringify({ ...sample, project: 'Other' })],
    'outside.json',
    { type: 'application/json' },
  )

  await user.click(
    await screen.findByRole('button', { name: 'Import Qaf chats' }),
  )
  const picker = screen.getByLabelText('Qaf history file')

  await user.upload(picker, file)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Choose a valid Qaf history file (version 1 or 2).',
  )
  expect(picker).toHaveAccessibleDescription(/Qaf history file/)
  expect(picker).toHaveFocus()
  expect(screen.queryByRole('checkbox', { name: 'ترتيب القراءة' })).toBeNull()

  await user.upload(
    picker,
    new File([JSON.stringify(sample)], 'history.json', {
      type: 'application/json',
    }),
  )

  expect(
    await screen.findByRole('checkbox', { name: 'ترتيب القراءة' }),
  ).toBeVisible()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('shows separately supplied screenshots after the ordered answer in preview and after saving', async () => {
  const batch = buildBatch([
    { kind: 'text', text: 'آخر فقرة', origin: 'original' },
  ])
  const images = [
    {
      kind: 'image',
      label: 'لقطة',
      description: 'صورة البطاقة',
      attachment: 'data:image/png;base64,AAAA',
    },
  ]
  const conversations = batch.conversations.map((chat) => ({
    ...chat,
    turns: chat.turns.map((turn) => ({ ...turn, images })),
  }))

  const { user } = await preview('تجربة', { ...batch, conversations })

  expect(screen.getByRole('img', { name: 'صورة البطاقة' })).toAppearAfter(
    screen.getByText('آخر فقرة'),
  )
  await user.click(screen.getByRole('checkbox', { name: 'Include turn 1' }))
  await user.click(screen.getByRole('button', { name: 'Save 1 turn' }))
  await screen.findByRole('heading', { name: 'Import results' })
  await user.click(screen.getByRole('button', { name: 'View saved questions' }))
  await user.click(await screen.findByRole('link', { name: 'سؤال' }))

  expect(
    await screen.findByRole('img', { name: 'صورة البطاقة' }),
  ).toAppearAfter(screen.getByText('آخر فقرة'))
})

it('preserves the quoted attribution beside an uncertain target without linking or claiming a source', async () => {
  const history = buildBatch([
    {
      kind: 'quote',
      origin: 'original',
      text: 'مثال',
      attribution: 'دليل الاختبار',
      url: 'javascript:alert(1)',
    },
  ])

  await preview('تجربة', history)

  const quote = screen.getByRole('blockquote')
  expect(quote).toHaveTextContent('مثال')
  expect(quote).toHaveTextContent('دليل الاختبار')
  expect(quote).toHaveTextContent('رابط غير مؤكد')
  expect(within(quote).queryByRole('link')).toBeNull()
})

it('shows a short takeaway by the selected word and expands the structured and original Arabic tables', async () => {
  const { user, unmount } = await preview('ترتيب القراءة')
  await user.click(screen.getByRole('checkbox', { name: 'Include turn 1' }))
  await user.click(screen.getByRole('button', { name: 'Save 1 turn' }))
  await screen.findByRole('heading', { name: 'Import results' })
  unmount()

  const reader = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=1',
  )
  await reader.user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await reader.user.click(screen.getByRole('button', { name: 'More actions' }))

  await reader.user.click(
    screen.getByRole('button', { name: /Study.*كيف أراجع البداية/ }),
  )

  const sheet = within(await screen.findByRole('dialog', { name: 'Study 1:1' }))

  expect(sheet.getByText('بِسۡمِ')).toBeVisible()
  expect(sheet.getByText('أقرأ ثم أتذكّر')).toBeVisible()
  expect(sheet.queryByRole('table')).toBeNull()

  await reader.user.click(sheet.getByText('Full answer'))

  expect(sheet.getByRole('table')).toBeVisible()

  await reader.user.click(sheet.getByText('عرض النص الأصلي'))

  expect(sheet.getAllByRole('table')).toHaveLength(2)

  for (const table of sheet.getAllByRole('table')) {
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['اللفظ', 'الموضع'])
    expect(within(table).getByRole('cell', { name: 'بِسْمِ' })).toBeVisible()
  }
})
