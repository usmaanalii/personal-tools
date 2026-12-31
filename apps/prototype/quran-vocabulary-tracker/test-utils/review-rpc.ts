import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { server } from '@prototype/src/test-server'
import { renderAtPath } from '@prototype/src/app/test-utils/render-at-path'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  learnedWordsUrl,
  mockChoicePage,
  readerAuth,
} from './vocabulary-learning'
import { mockNativeDialog } from './vocabulary-reader'
import type { ReviewStateResponse } from '../review/client'

export const reviewRpc = `${new URL(learnedWordsUrl).origin}/rest/v1/rpc/prototype_quran_vocabulary__`

export function buildReviewState(
  overrides: Partial<ReviewStateResponse>,
): ReviewStateResponse {
  return {
    active: null,
    today: '2026-12-30',
    items: [],
    suggested: [],
    ...overrides,
  }
}

export async function startGuidedReviewOnPageThree() {
  const user = userEvent.setup()
  mockNativeDialog()
  mockChoicePage()
  server.use(
    http.post(`${reviewRpc}start_review`, async ({ request }) => {
      const { round_id, selection, practice_mode } = z
        .object({
          round_id: z.uuid(),
          selection: z.tuple([z.literal('2:7:4')]),
          practice_mode: z.literal('guided'),
        })
        .parse(await request.json())

      return HttpResponse.json({
        id: round_id,
        mode: practice_mode,
        words: selection,
        attempts: [],
        first: null,
      })
    }),
  )

  renderAtPath('/quran-vocabulary-tracker/?page=3', readerAuth)
  const press = async (name: string) =>
    user.click(await screen.findByRole('button', { name }))

  await press('Show controls')
  await press('Review')
  await user.click(await screen.findByRole('checkbox', { name: /2:7:4/ }))
  await press('Start review')

  return { user, press }
}
