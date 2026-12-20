import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { renderReader } from './quran-reader.test-render'

afterEach(() => window.history.pushState({}, '', '/'))

it('shows the saved verse and focuses Bookmarks when Bookmarks is selected', async () => {
  const { user } = await renderReader()
  const header = within(
    screen.getByRole('navigation', { name: 'Reader controls' }),
  )
  expect(
    header.getByRole('button', { name: 'Read', pressed: true }),
  ).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Bookmark verse 1' }))
  await user.click(header.getByRole('button', { name: /Bookmarks/ }))
  expect(screen.getByRole('heading', { name: 'Bookmarks 1' })).toHaveFocus()
  expect(screen.getByRole('button', { name: /Al-Fātiḥah 1:1/ })).toBeVisible()
})

describe('Quran reader bookmarks', () => {
  it('marks Bookmarks as the selected Reader destination', async () => {
    const { user } = await renderReader()
    expect(
      screen.getByRole('button', { name: 'Read', pressed: true }),
    ).toBeVisible()
    await user.click(
      screen.getByRole('button', { name: /Bookmarks/, pressed: false }),
    )
    expect(
      screen.getByRole('button', { name: /Bookmarks/, pressed: true }),
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Read', pressed: false }),
    ).toBeVisible()
    expect(
      screen.getByText('Your saved verses will find a home here.'),
    ).toBeVisible()
  })

  it('marks the verse bookmark as pressed when Bookmark verse is selected', async () => {
    const { user } = await renderReader()
    const bookmark = screen.getByRole('button', { name: 'Bookmark verse 1' })

    expect(bookmark).toHaveAttribute('aria-pressed', 'false')
    await user.click(bookmark)
    expect(bookmark).toHaveAttribute('aria-pressed', 'true')
  })

  it('keeps verse bookmarks with the same verse number in separate chapters', async () => {
    const { user } = await renderReader()
    await user.click(screen.getByRole('button', { name: 'Bookmark verse 1' }))
    await user.click(screen.getByRole('button', { name: /^NEXT/ }))

    const otherBookmark = await screen.findByRole('button', {
      name: 'Bookmark verse 1',
      pressed: false,
    })
    await user.click(otherBookmark)
    await user.click(screen.getByRole('button', { name: 'Bookmarks' }))

    expect(screen.getByRole('heading', { name: 'Bookmarks 2' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Al-Fātiḥah 1:1' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Al-Baqarah 2:1' })).toBeVisible()
  })
})

describe('Quran reader chapter bookmark', () => {
  it('keeps a saved chapter tied to its original chapter after reading another', async () => {
    const { user } = await renderReader()
    await user.click(
      screen.getByRole('button', { name: 'Bookmark this chapter' }),
    )
    await user.click(screen.getByRole('button', { name: /^NEXT/ }))
    expect(
      screen.getByRole('button', {
        name: 'Bookmark this chapter',
        pressed: false,
      }),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Bookmarks' }))
    await user.click(screen.getByRole('button', { name: /Al-Fātiḥah/ }))
    expect(screen.getByRole('heading', { name: 'Al-Fātiḥah' })).toHaveFocus()
    expect(
      screen.getByRole('button', {
        name: 'Bookmark this chapter',
        pressed: true,
      }),
    ).toBeVisible()
  })

  it('marks the chapter bookmark as pressed when Bookmark this chapter is selected', async () => {
    const { user } = await renderReader()

    const bookmark = screen.getByRole('button', {
      name: 'Bookmark this chapter',
      pressed: false,
    })
    await user.click(bookmark)

    expect(
      screen.getByRole('button', {
        name: 'Bookmark this chapter',
        pressed: true,
      }),
    ).toBeVisible()
  })
})

describe('Quran reader saved verse removal', () => {
  it('shows the empty bookmarks message when the last saved verse is unbookmarked', async () => {
    const { user } = await renderReader()

    await user.click(screen.getByRole('button', { name: 'Bookmark verse 1' }))
    await user.click(
      within(
        screen.getByRole('navigation', { name: 'Reader controls' }),
      ).getByRole('button', { name: /Bookmarks/ }),
    )
    await user.click(screen.getByRole('button', { name: /Al-Fātiḥah 1:1/ }))
    await user.click(
      screen.getByRole('button', { name: 'Bookmark verse 1', pressed: true }),
    )

    expect(
      screen.getByRole('button', { name: 'Bookmark verse 1', pressed: false }),
    ).toBeVisible()
    await user.click(
      within(
        screen.getByRole('navigation', { name: 'Reader controls' }),
      ).getByRole('button', { name: 'Bookmarks' }),
    )
    expect(
      screen.getByText('Your saved verses will find a home here.'),
    ).toBeVisible()
  })
})
