import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { SearchResults } from './search-results'

it('shows literal translation text when it contains angle brackets', () => {
  const translation = 'Merciful <example>'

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
            translation,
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

  expect(screen.getByText(translation)).toBeVisible()
})
