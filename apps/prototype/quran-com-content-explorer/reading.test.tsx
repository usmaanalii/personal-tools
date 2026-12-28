import { act, fireEvent, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../src/test-server'
import { expect, it, vi } from 'vitest'
import { openExplorer } from './explorer.test-data'

it('opens aayah details from a mouse hold with the menus hidden and keeps them open on release', async () => {
  server.use(
    http.get(
      '*/functions/v1/quran-reader/v3/quran-com-content-explorer/details',
      () => HttpResponse.error(),
    ),
  )

  const user = openExplorer()
  await act(() => vi.dynamicImportSettled())
  const marker = await screen.findByRole('button', { name: 'Aayah 1:1' })
  await user.click(screen.getByRole('button', { name: 'Hide page controls' }))

  fireEvent.pointerDown(marker, { pointerType: 'mouse', button: 0 })
  await screen.findByText('Aayah 1:1')
  fireEvent.pointerUp(marker, { pointerType: 'mouse' })
  fireEvent.click(marker, { detail: 1 })

  expect(screen.getByRole('button', { name: 'Quran text' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(screen.getByRole('button', { name: 'Page menu' })).toBeVisible()
})

it('hides the menus on an aayah click and reopens the selected word on a second word click', async () => {
  const user = openExplorer()
  await act(() => vi.dynamicImportSettled())
  const word = await screen.findByRole('button', { name: 'بِسۡمِ' })
  await user.click(word)

  await user.click(screen.getByRole('button', { name: 'Aayah 1:1' }))

  expect(screen.queryByRole('button', { name: 'Page menu' })).toBeNull()
  expect(screen.queryByRole('tablist')).toBeNull()
  expect(word).toHaveAttribute('aria-pressed', 'true')

  await user.click(word)

  expect(screen.getByRole('button', { name: 'Page menu' })).toBeVisible()
  expect(screen.getByText('1:1:1')).toBeVisible()
})

it('hides both menus from the page background and restores the same selection with Enter', async () => {
  const user = openExplorer()
  await act(() => vi.dynamicImportSettled())
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

  await user.click(screen.getByRole('button', { name: 'Hide page controls' }))

  expect(screen.queryByRole('button', { name: 'Page menu' })).toBeNull()
  expect(
    screen.queryByRole('navigation', { name: 'Page navigation' }),
  ).toBeNull()
  expect(screen.queryByRole('tablist')).toBeNull()
  expect(
    screen.getByRole('button', { name: 'Show page controls' }),
  ).toHaveFocus()

  await user.keyboard('{Enter}')

  expect(screen.getByRole('button', { name: 'Page menu' })).toBeVisible()
  expect(screen.getByRole('tablist')).toBeVisible()
  expect(screen.getByText('1:1:1')).toBeVisible()
})
