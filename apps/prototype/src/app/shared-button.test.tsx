import { Button, Icon, IconButton } from '@scratch-pages/ui'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

it('shows a named search icon with a matching hint and activates it from the keyboard', async () => {
  const user = userEvent.setup()
  const onSearch = vi.fn()
  render(
    <IconButton icon="search" label="Search chapters" onClick={onSearch} />,
  )

  await user.tab()
  await user.keyboard('{Enter}')

  const search = screen.getByRole('button', { name: 'Search chapters' })

  expect(search).toHaveAttribute('title', 'Search chapters')
  expect(search).not.toHaveTextContent(/\S/)
  expect(search.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  expect(onSearch).toHaveBeenCalledOnce()
})

it('fills the selected favourite and leaves the unselected star outlined', () => {
  const { rerender } = render(
    <IconButton icon="favourite" label="Favourite" aria-pressed={false} />,
  )

  const star = screen.getByRole('button', { name: 'Favourite', pressed: false })

  expect(star.querySelector('svg')).toHaveAttribute('fill', 'none')

  rerender(<IconButton icon="favourite" label="Favourite" aria-pressed />)

  expect(star).toHaveAttribute('aria-pressed', 'true')
  expect(star.querySelector('svg')).toHaveAttribute('fill', 'currentColor')
})

it('keeps the magnifier hollow when search is the selected view', () => {
  render(<IconButton icon="search" label="Search" aria-pressed />)

  const search = screen.getByRole('button', { name: 'Search', pressed: true })

  expect(search.querySelector('svg')).toHaveAttribute('fill', 'none')
})

it('keeps a visible action label beside its decorative icon', () => {
  render(<Button icon="add">Add follow-up</Button>)

  const add = screen.getByRole('button', { name: 'Add follow-up' })

  expect(add).toHaveTextContent('Add follow-up')
  expect(add.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
})

it('renders each suite action as a decorative 20px icon', () => {
  const actions = [
    'add',
    'alert',
    'back',
    'bookmark',
    'check',
    'chapters',
    'close',
    'controls',
    'copy',
    'edit',
    'favourite',
    'filter',
    'forward',
    'history',
    'home',
    'library',
    'menu',
    'more',
    'next',
    'play',
    'previous',
    'read',
    'reset',
    'retry',
    'search',
    'settings',
    'signOut',
    'undo',
  ] as const

  const { container } = render(
    actions.map((name) => <Icon key={name} name={name} />),
  )

  expect(
    container.querySelectorAll(
      'svg[aria-hidden="true"][width="20"][height="20"]',
    ),
  ).toHaveLength(actions.length)
})

it('does not submit a form when a default button is activated', async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn()
  render(
    <form
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      <Button>Open options</Button>
      <Button type="submit">Save</Button>
    </form>,
  )

  await user.click(screen.getByRole('button', { name: 'Open options' }))

  expect(onSubmit).not.toHaveBeenCalled()

  await user.click(screen.getByRole('button', { name: 'Save' }))

  expect(onSubmit).toHaveBeenCalledOnce()
})
