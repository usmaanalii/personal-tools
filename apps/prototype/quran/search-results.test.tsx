import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { SearchResults } from './search-results'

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
