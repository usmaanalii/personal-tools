import { ViewSwitcher } from '@scratch-pages/ui'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

it('requests Bookmarks on Enter and marks it selected when the view changes', async () => {
  const user = userEvent.setup()
  const onValueChange = vi.fn()
  const options = [
    { value: 'chapters', label: 'Chapters' },
    { value: 'bookmarks', label: 'Bookmarks' },
  ]

  const { rerender } = render(
    <ViewSwitcher
      label="Chapter views"
      options={options}
      value="chapters"
      onValueChange={onValueChange}
    />,
  )

  const group = within(screen.getByRole('group', { name: 'Chapter views' }))
  const chapters = group.getByRole('button', {
    name: 'Chapters',
    pressed: true,
  })
  const bookmarks = group.getByRole('button', {
    name: 'Bookmarks',
    pressed: false,
  })

  await user.tab()
  expect(chapters).toHaveFocus()
  await user.tab()
  expect(bookmarks).toHaveFocus()
  await user.keyboard('{Enter}')

  expect(onValueChange).toHaveBeenCalledExactlyOnceWith('bookmarks')

  rerender(
    <ViewSwitcher
      label="Chapter views"
      options={options}
      value="bookmarks"
      onValueChange={onValueChange}
    />,
  )

  expect(
    group.getByRole('button', { name: 'Bookmarks', pressed: true }),
  ).toBeVisible()
  expect(
    group.getByRole('button', { name: 'Chapters', pressed: false }),
  ).toBeVisible()
})
