import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { FixtureGallery } from './fixture-gallery'

it('shows the remembered and confirmed passages separately in the import example', () => {
  render(<FixtureGallery />)

  const example = within(
    screen.getByRole('article', { name: 'Import a structured answer' }),
  )

  expect(
    example.getAllByRole('definition').map(({ textContent }) => textContent),
  ).toEqual(['Maryam · هضما', 'Ṭā Hā 111–112 · هَضۡمٗا'])
})
