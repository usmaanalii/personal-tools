import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { z } from 'zod'
import { expect, test } from '../infrastructure/accessibility'

const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

const storyIndexSchema = z.object({
  entries: z.record(
    z.string(),
    z.object({
      id: z.string(),
      type: z.enum(['story', 'docs']),
      tags: z.array(z.string()).optional(),
    }),
  ),
})

const indexPath = resolve(
  __dirname,
  '../../../../packages/ui/storybook-static/index.json',
)
const index = storyIndexSchema.parse(
  JSON.parse(readFileSync(indexPath, 'utf8')),
)
const stories = Object.values(index.entries).filter(
  ({ type }) => type === 'story',
)

if (stories.length === 0) {
  throw new Error('The built Storybook index contains no stories to audit.')
}

declare global {
  interface Window {
    __STORYBOOK_ADDONS_CHANNEL__?: {
      last(event: 'storyFinished'):
        | readonly {
            storyId: string
            status: 'success' | 'error'
          }[]
        | undefined
    }
  }
}

for (const { id, tags } of stories) {
  test(`${id} has no axe accessibility violations`, async ({
    page,
    expectNoAxeViolations,
  }) => {
    await page.goto(`iframe.html?viewMode=story&id=${encodeURIComponent(id)}`)

    // Storybook finishes its loaders and play function before emitting this event.
    const finished = await page.waitForFunction((storyId) => {
      const [result] =
        window.__STORYBOOK_ADDONS_CHANNEL__?.last('storyFinished') ?? []

      return result?.storyId === storyId && result
    }, id)
    expect(await finished.jsonValue()).toMatchObject({ status: 'success' })
    await page.evaluate(() => document.fonts.ready)

    await expectNoAxeViolations(
      tags?.includes('axe-best-practices')
        ? [...wcagTags, 'best-practice']
        : wcagTags,
    )
  })
}
