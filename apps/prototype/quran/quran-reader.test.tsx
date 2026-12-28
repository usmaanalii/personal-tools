import { render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../src/app/app'
import { http, HttpResponse } from 'msw'
import { server, chapterCatalogueEndpoint } from '../src/test-server'
import { renderReader } from './quran-reader.test-render'

afterEach(() => window.history.pushState({}, '', '/'))

it('opens Read by default and shows only the selected destination', async () => {
  const { user } = await renderReader()
  const controls = within(
    screen.getByRole('navigation', { name: 'Reader controls' }),
  )
  expect(
    controls.getByRole('button', { name: 'Read', pressed: true }),
  ).toBeVisible()
  expect(
    screen.queryByRole('heading', { name: /^Chapters/ }),
  ).not.toBeInTheDocument()
  expect(screen.queryByText('A moment with the Quran.')).not.toBeInTheDocument()

  await user.click(controls.getByRole('button', { name: 'Chapters' }))
  expect(screen.getByRole('heading', { name: /^Chapters/ })).toHaveFocus()
  expect(
    screen.queryByRole('region', { name: 'Verses' }),
  ).not.toBeInTheDocument()
  await user.click(controls.getByRole('button', { name: 'Read' }))
  expect(screen.getByRole('region', { name: 'Verses' })).toBeVisible()
})

it('marks the verses as busy while the chapter list loads', async ({
  onTestFinished,
}) => {
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(new HttpResponse(null, { status: 503 })))
  server.use(http.get(chapterCatalogueEndpoint, () => pending.promise))
  window.history.pushState({}, '', '/quran-translation-grammar/')
  render(<App />)

  expect(await screen.findByText('Loading chapters…')).toHaveAttribute(
    'role',
    'status',
  )
  expect(
    screen.getByRole('heading', { name: 'Quran Translation & Grammar' }),
  ).toBeVisible()
  expect(screen.getByRole('region', { name: 'Sources' })).toBeVisible()
  const reading = screen.getByRole('region', { name: 'Current chapter' })
  expect(reading).toHaveAttribute('aria-busy', 'true')
  expect(within(reading).queryByRole('button')).not.toBeInTheDocument()
})

it('omits bookmark actions from the loaded reader', async () => {
  await renderReader()

  expect(screen.getByText('1:1')).toBeVisible()
  expect(screen.queryAllByRole('button', { name: /bookmark/i })).toHaveLength(0)
})

it('shows labels for Read and Chapters and an icon for Search', async () => {
  await renderReader()

  const controls = within(
    screen.getByRole('navigation', { name: 'Reader controls' }),
  )

  expect(
    controls.getByRole('button', { name: 'Search' }),
  ).not.toHaveTextContent(/\S/)
  expect(controls.getByRole('button', { name: 'Read' })).toHaveTextContent(
    'Read',
  )
  expect(controls.getByRole('button', { name: 'Chapters' })).toHaveTextContent(
    'Chapters',
  )
})

it('opens Al-Baqarah at the beginning when selected in Chapters', async () => {
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: 'Chapters' }))
  await user.click(screen.getByRole('button', { name: /Al-Baqarah/ }))
  expect(
    await screen.findByRole('heading', { name: 'Al-Baqarah' }),
  ).toHaveFocus()
  expect(screen.getByText('Page 1')).toBeVisible()
})

describe('Quran reader chapter search', () => {
  it('shows Search chapters and Close search buttons without text', async () => {
    const { user } = await renderReader()
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    const search = screen.getByRole('button', { name: 'Search chapters' })

    await user.click(search)

    expect(search).not.toHaveTextContent(/\S/)
    expect(
      screen.getByRole('button', { name: 'Close search' }),
    ).not.toHaveTextContent(/\S/)
  })

  it('clears the filter when the search toggle closes the field', async () => {
    const { user } = await renderReader()
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    const toggle = screen.getByRole('button', { name: 'Search chapters' })
    await user.click(toggle)
    await user.type(
      screen.getByRole('textbox', { name: 'Search chapters' }),
      'unknown chapter',
    )
    await user.click(toggle)
    expect(
      screen.queryByRole('textbox', { name: 'Search chapters' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Al-Fātiḥah/ })).toBeVisible()
  })

  it('shows no matching chapters and retains the query when changing views', async () => {
    const { user } = await renderReader()
    const url = window.location.href
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    await user.click(screen.getByRole('button', { name: 'Search chapters' }))
    await user.type(
      screen.getByRole('textbox', { name: 'Search chapters' }),
      'unknown chapter',
    )
    expect(screen.getByRole('status')).toHaveTextContent(
      'No chapters match this search.',
    )
    await user.click(
      within(
        screen.getByRole('navigation', { name: 'Reader controls' }),
      ).getByRole('button', { name: 'Read' }),
    )
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    expect(
      screen.getByRole('textbox', { name: 'Search chapters' }),
    ).toHaveValue('unknown chapter')
    expect(window.location.href).toBe(url)
  })

  it('clears the query and restores focus when Close search is selected', async () => {
    const { user } = await renderReader()
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    const toggle = screen.getByRole('button', { name: 'Search chapters' })
    await user.click(toggle)
    await user.type(
      screen.getByRole('textbox', { name: 'Search chapters' }),
      'Yūnus',
    )
    await user.click(screen.getByRole('button', { name: 'Close search' }))

    expect(toggle).toHaveFocus()
    await user.click(toggle)
    expect(
      screen.getByRole('textbox', { name: 'Search chapters' }),
    ).toHaveValue('')
    expect(screen.getByRole('button', { name: /Al-Fātiḥah/ })).toBeVisible()
  })

  it('shows the chapters matching the entered name', async () => {
    const { user } = await renderReader()

    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    await user.click(screen.getByRole('button', { name: 'Search chapters' }))
    const search = screen.getByRole('textbox', { name: 'Search chapters' })
    await user.type(search, 'Yūnus')

    expect(screen.getByRole('button', { name: /Yūnus/ })).toBeVisible()
    expect(
      screen.queryByRole('button', { name: /Al-Fātiḥah/ }),
    ).not.toBeInTheDocument()
  })
})

describe('Quran reader chapter navigation', () => {
  it('shows the next available chapter when Next is selected', async () => {
    const { user } = await renderReader()

    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    await user.click(screen.getByRole('button', { name: /Yūnus/ }))
    await user.click(screen.getByRole('button', { name: /NEXT/ }))

    expect(screen.getByRole('heading', { name: 'Al-Kahf' })).toBeVisible()
    expect(await screen.findByText('18:1')).toBeVisible()
  })
})
