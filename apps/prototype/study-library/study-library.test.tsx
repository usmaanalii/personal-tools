import { render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { userEvent } from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, it, vi } from 'vitest'
import page320 from '../public/qul/p320.json'
import page511 from '../public/qul/p511.json'
import {
  buildFontResponse,
  fontIntegrity,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import { StudyLibrary } from './study-library'
import { comparisonEntry } from './study-fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(document, 'fonts')
})

function renderStudyLibrary(
  overrides: Partial<ComponentProps<typeof StudyLibrary>> = {},
) {
  mockPageFontAndGetRegistry()
  server.use(
    http.get(new URL('/qul/p320.json', location.origin).href, () =>
      HttpResponse.json({ ...page320, fontIntegrity }),
    ),
    http.get(
      new URL('/qul/p320.woff2', location.origin).href,
      buildFontResponse,
    ),
    http.get(new URL('/qul/p511.json', location.origin).href, () =>
      HttpResponse.json({ ...page511, fontIntegrity }),
    ),
    http.get(
      new URL('/qul/p511.woff2', location.origin).href,
      buildFontResponse,
    ),
  )

  return render(
    <StudyLibrary concept="modern" assetBaseUrl="/qul/" {...overrides} />,
  )
}

it('returns focus to the saved learning through the labelled back icon', async () => {
  const user = userEvent.setup()
  renderStudyLibrary()
  await screen.findByRole('region', { name: 'Mushaf page 320' })

  await user.click(
    screen.getByRole('button', { name: 'Learnings on this page' }),
  )
  const learning = screen.getByRole('button', { name: comparisonEntry.title })
  await user.click(learning)
  expect(
    screen.getByRole('heading', { name: comparisonEntry.title }),
  ).toBeVisible()
  const back = screen.getByRole('button', { name: 'Back to page 320' })

  expect(back.querySelector('svg')).toBeVisible()
  expect(back).toHaveTextContent('Back to page 320')

  await user.click(back)

  expect(screen.getByRole('heading', { name: 'Page 320' })).toBeVisible()
  expect(learning).toHaveFocus()
})

it('opens the Luqmān answer from a remembered fragment in Library', async () => {
  const user = userEvent.setup()
  renderStudyLibrary()
  await screen.findByRole('region', { name: 'Mushaf page 320' })

  await user.click(screen.getByRole('button', { name: 'Library' }))
  await user.type(
    screen.getByRole('searchbox', { name: 'Search learning' }),
    'Luqman advice',
  )
  await user.click(screen.getByRole('button', { name: 'بم بدأ لقمان وصيته؟' }))

  expect(
    within(screen.getByRole('article')).getByText('Luqmān 13'),
  ).toBeVisible()
  expect(screen.getByText(/Start recall from/)).toBeVisible()
})

it('shows the same occurrence after switching editions and returns to its question', async () => {
  const user = userEvent.setup()
  renderStudyLibrary()
  await screen.findByRole('region', { name: 'Mushaf page 320' })

  await user.click(
    screen.getByRole('button', { name: 'Learnings on this page' }),
  )
  await user.click(screen.getByRole('button', { name: comparisonEntry.title }))
  await user.click(
    screen.getByRole('button', { name: 'Open exact occurrence' }),
  )
  await user.click(
    screen.getByRole('button', { name: 'Switch to Foundation layout sample' }),
  )

  expect(screen.getByText('Foundation layout sample 1441H')).toBeVisible()
  expect(screen.getByText(comparisonEntry.occurrence.word)).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Switch to QUL 1421H' }))
  await user.click(screen.getByRole('button', { name: 'Back to question' }))

  expect(
    screen.getByRole('heading', { name: comparisonEntry.title }),
  ).toHaveFocus()
})

it('opens the source disclosure beneath the visual comparison', async () => {
  const user = userEvent.setup()
  renderStudyLibrary()
  await screen.findByRole('region', { name: 'Mushaf page 320' })

  await user.click(
    screen.getByRole('button', { name: 'Learnings on this page' }),
  )
  await user.click(screen.getByRole('button', { name: comparisonEntry.title }))
  await user.click(screen.getByRole('button', { name: 'Visual comparison' }))
  await user.click(screen.getByText('Sources', { selector: 'summary' }))

  expect(screen.getByRole('table', { name: 'Ṭā Hā 118–119' })).toBeVisible()
  expect(screen.getByRole('link', { name: 'QUL page 320' })).toBeVisible()
  expect(screen.getByText('Named reference · Unchecked')).toBeVisible()
})

it('saves an unanswered question linked to the selected Mushaf word', async () => {
  const user = userEvent.setup()
  const question = 'ما ترتيب هاتين الكلمتين؟'
  renderStudyLibrary()
  await screen.findByRole('region', { name: 'Mushaf page 320' })

  await user.click(screen.getByRole('button', { name: 'Capture from a word' }))
  await user.click(screen.getByRole('button', { name: 'تَظۡمَؤُاْ' }))
  await user.type(screen.getByRole('textbox', { name: 'Question' }), question)
  await user.click(screen.getByRole('button', { name: 'Save question' }))

  expect(screen.getByRole('heading', { name: question })).toBeVisible()
  expect(
    screen.getByText('Question saved for review. Answer pending.'),
  ).toBeVisible()

  await user.click(
    screen.getByRole('button', { name: 'Open exact occurrence' }),
  )

  expect(screen.getByText('20:119:3')).toBeVisible()
})

it('finds the confirmed imported question using the original remembered terms', async () => {
  const user = userEvent.setup()
  renderStudyLibrary()
  await screen.findByRole('region', { name: 'Mushaf page 320' })

  await user.click(screen.getByRole('button', { name: 'Library' }))
  await user.click(
    screen.getByRole('button', { name: 'Import a structured answer' }),
  )
  await user.click(
    screen.getByRole('button', { name: 'Save confirmed import' }),
  )
  await user.click(screen.getByRole('button', { name: 'Back to Library' }))
  await user.type(
    screen.getByRole('searchbox', { name: 'Search learning' }),
    'Maryam هضما',
  )
  await user.click(screen.getByRole('button', { name: 'أين وردت كلمة هضمًا؟' }))

  expect(
    within(screen.getByRole('article')).getByText('Ṭā Hā 111–112'),
  ).toBeVisible()
})

it('opens the selected Al-Fatḥ occurrence when browsing Surahs', async () => {
  const user = userEvent.setup()
  renderStudyLibrary()
  await screen.findByRole('region', { name: 'Mushaf page 320' })

  await user.click(screen.getByRole('button', { name: 'Browse Surahs' }))
  await user.click(screen.getByRole('button', { name: 'Al-Fatḥ 2' }))

  expect(screen.getByRole('heading', { name: 'Page 511' })).toBeVisible()
  expect(screen.getByText('48:2:1')).toBeVisible()
})

it('reveals the missing transition in the Maryam recall sequence', async () => {
  const user = userEvent.setup()
  renderStudyLibrary()
  await screen.findByRole('region', { name: 'Mushaf page 320' })

  await user.click(screen.getByRole('button', { name: 'Recall' }))
  const sequence = within(screen.getByRole('list', { name: 'Recall sequence' }))
  expect(sequence.getByText('Missing step')).toBeVisible()
  expect(sequence.queryByText('وَيَقُولُ')).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Reveal step' }))

  expect(sequence.getByText('وَيَقُولُ')).toBeVisible()
})

it('restores the page learnings after retrying a failed lookup', async () => {
  const user = userEvent.setup()
  renderStudyLibrary({ initialLookup: 'failure' })
  await screen.findByRole('region', { name: 'Mushaf page 320' })

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Could not load page learnings.',
  )
  await user.click(screen.getByRole('button', { name: 'Retry lookup' }))
  await user.click(
    screen.getByRole('button', { name: 'Learnings on this page' }),
  )

  expect(
    screen.getByRole('button', { name: comparisonEntry.title }),
  ).toBeVisible()
})

it('opens the parent explanation from the independently titled follow-up', async () => {
  const user = userEvent.setup()
  renderStudyLibrary()
  await screen.findByRole('region', { name: 'Mushaf page 320' })

  await user.click(screen.getByRole('button', { name: 'Library' }))
  await user.click(screen.getByRole('button', { name: 'ما الكلمة بعد مبينًا؟' }))
  await user.click(
    screen.getByRole('button', {
      name: /Original question.*كيف تبدأ سورة الفتح/,
    }),
  )

  expect(
    screen.getByRole('heading', { name: 'كيف تبدأ سورة الفتح؟' }),
  ).toHaveFocus()
})

it('keeps a question captured from Library unlinked', async () => {
  const user = userEvent.setup()
  const question = 'ما موضع هذا التعبير؟'
  renderStudyLibrary()
  await screen.findByRole('region', { name: 'Mushaf page 320' })

  await user.click(screen.getByRole('button', { name: 'Library' }))
  await user.click(screen.getByRole('button', { name: 'New question' }))
  await user.type(screen.getByRole('textbox', { name: 'Question' }), question)
  await user.click(screen.getByRole('button', { name: 'Save question' }))

  expect(screen.getByRole('heading', { name: question })).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Open exact occurrence' }),
  ).not.toBeInTheDocument()
})

it('keeps recall history behind the signed-out state', async () => {
  const user = userEvent.setup()
  renderStudyLibrary({ initialLookup: 'signed-out' })

  await user.click(screen.getByRole('button', { name: 'Recall' }))

  expect(
    screen.queryByRole('list', { name: 'Recall sequence' }),
  ).not.toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Use sample account' }),
  ).toBeVisible()
})
