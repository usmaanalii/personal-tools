import { expectNextOnLeft } from '../../reading-navigation'
import { test } from '@playwright/test'

test('Quran Vocabulary Tracker shows Next word to the left of Previous word', async ({
  page,
}) => {
  await page.goto('./quran-vocabulary-tracker/?page=1&view=word&word=1%3A1%3A1')

  await expectNextOnLeft(
    page.getByRole('button', { name: 'Next word' }),
    page.getByRole('button', { name: 'Previous word' }),
  )
})
