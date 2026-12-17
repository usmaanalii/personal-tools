import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { SearchResults } from './search-results'

it('shows an attributed result and reports which verse was selected', async () => {
  const onSelect = vi.fn()
  render(
    <SearchResults
      state={{
        status: 'ready',
        results: [
          {
            chapter: 1,
            verse: 3,
            chapterName: 'Al-Fātiḥah',
            arabic: 'الرَّحْمَٰنِ الرَّحِيمِ',
            translation: 'The Most Merciful',
            translationName: 'Translator',
          },
        ],
        nextPage: null,
        coverage: 'complete',
      }}
      onSelect={onSelect}
      onRetry={() => {}}
      onNextPage={() => {}}
    />,
  )
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: /Al-Fātiḥah 1:3/ }))
  expect(screen.getByText('الرَّحْمَٰنِ الرَّحِيمِ')).toBeVisible()
  expect(screen.getByText('The Most Merciful')).toBeVisible()
  expect(screen.getByText('Translator')).toBeVisible()
  expect(onSelect).toHaveBeenCalledWith(1, 3)
})

it('shows translation text without provider markup', () => {
  render(
    <SearchResults
      state={{
        status: 'ready',
        results: [
          {
            chapter: 1,
            verse: 3,
            chapterName: 'Al-Fātiḥah',
            arabic: 'نص',
            translation:
              'Merciful<sup>1</sup><img src=x alt="Unexpected translation image" onerror=alert(1)>',
            translationName: 'Translator',
          },
        ],
        nextPage: null,
        coverage: 'complete',
      }}
      onSelect={() => {}}
      onRetry={() => {}}
      onNextPage={() => {}}
    />,
  )
  expect(screen.getByText('Merciful')).toBeVisible()
  expect(screen.queryByText(/onerror/)).not.toBeInTheDocument()
  expect(
    screen.queryByRole('img', { name: 'Unexpected translation image' }),
  ).not.toBeInTheDocument()
})

it('calls onRetry when Retry search is selected', async () => {
  const retry = vi.fn()
  render(
    <SearchResults
      state={{ status: 'error' }}
      onSelect={() => {}}
      onRetry={retry}
      onNextPage={() => {}}
    />,
  )
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: 'Retry search' }))
  expect(retry).toHaveBeenCalledOnce()
})

it('calls onNextPage with the next page when Next results is selected', async () => {
  const next = vi.fn()
  render(
    <SearchResults
      state={{
        status: 'ready',
        results: [
          {
            chapter: 1,
            verse: 3,
            chapterName: 'Al-Fātiḥah',
            arabic: 'نص',
            translation: 'Merciful',
            translationName: 'Translator',
          },
        ],
        nextPage: '2',
        coverage: 'complete',
      }}
      onSelect={() => {}}
      onRetry={() => {}}
      onNextPage={next}
    />,
  )
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: 'Next results' }))
  expect(next).toHaveBeenCalledWith('2')
})

it('shows the empty-page message and calls onNextPage', async () => {
  const next = vi.fn()
  render(
    <SearchResults
      state={{
        status: 'ready',
        results: [],
        nextPage: '2',
        coverage: 'complete',
      }}
      onSelect={() => {}}
      onRetry={() => {}}
      onNextPage={next}
    />,
  )
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: 'Next results' }))
  expect(next).toHaveBeenCalledWith('2')
  expect(screen.getByRole('status')).toHaveTextContent(
    'No matches on this page. Continue to the next page.',
  )
})
