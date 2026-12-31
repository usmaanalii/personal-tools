/// <reference lib="es2024.promise" />
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse } from 'msw'
import { vi } from 'vitest'
import type {
  QuranWord,
  VersesResponse,
} from '@scratch-pages/api-contracts/quran'
import { ReaderExample } from '../quran-reader.test-render'
import type { ReaderAuth } from '../../src/app/reader-account'
import { server, mockVersePage } from '../../src/test-server'
import {
  buildWord,
  chapters,
} from '@prototype/src/features/quran/quran-fixtures.test-data'
// Keep cold route compilation outside the first UI query's timeout.
import '../quran-reader'

function buildSelectableWords() {
  return [
    buildWord(),
    buildWord({
      position: 2,
      arabic: 'ٱللَّهِ',
      meaning: 'of Allah',
      transliteration: 'l-lahi',
    }),
  ]
}

export async function renderWords({
  auth,
  verseWords = buildSelectableWords(),
  chapter = 1,
  verseNumber = 1,
}: {
  verseWords?: QuranWord[]
  auth?: ReaderAuth
  chapter?: number
  verseNumber?: number
} = {}) {
  const firstWord = verseWords[0]
  if (!firstWord) throw new Error('Expected a selectable word fixture')
  const buildPage = (
    chapter: number,
    verse: number,
    nextPage: number | null,
  ): VersesResponse => ({
    verses: [
      {
        number: verse,
        arabic: verseWords.map((word) => word.arabic).join(' '),
        translationHtml: 'Verse translation',
        words: verseWords.map((word) => ({ ...word, chapter, verse })),
      },
    ],
    translationName: 'Verse translator',
    nextPage,
  })
  const pages = new Map<string, VersesResponse>([
    ['1:1', buildPage(1, verseNumber, null)],
    ['2:1', buildPage(2, 1, 2)],
    ['2:2', buildPage(2, 21, null)],
    [`${chapter}:1`, buildPage(chapter, verseNumber, chapter === 2 ? 2 : null)],
  ])
  server.use(
    mockVersePage(({ request, params: { chapter } }) => {
      const params = new URL(request.url).searchParams
      const page = pages.get(`${chapter}:${params.get('page')}`)
      return page
        ? HttpResponse.json(page)
        : HttpResponse.json(
            { error: 'No fixture for this chapter and page' },
            { status: 404 },
          )
    }),
  )
  window.history.pushState({}, '', '/quran-translation-grammar/')
  render(<ReaderExample {...(auth && { auth })} />)
  await act(() => vi.dynamicImportSettled())

  const user = userEvent.setup()
  // The initial render waits for both the chapter list and the first verse page.
  await screen.findByRole(
    'button',
    { name: `${firstWord.arabic} · 1:${verseNumber}:1` },
    { timeout: 3000 },
  )
  if (chapter !== 1) {
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    await user.click(
      screen.getByRole('button', {
        name: new RegExp(
          `^${chapter}\\s*${chapters.find((item) => item.id === chapter)?.name}`,
        ),
      }),
    )
  }
  const word = await screen.findByRole('button', {
    name: `${firstWord.arabic} · ${chapter}:${verseNumber}:1`,
  })
  return { user, word }
}
