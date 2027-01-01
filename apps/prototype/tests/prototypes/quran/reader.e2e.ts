import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mockQuranContent } from './content-fixture'

test('shows Opening before leaving home and restores Prototypes on Back', async ({
  page,
}) => {
  await mockQuranContent(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  const sources = page.getByRole('link', { name: /Quran Word Sources/ })

  // Locators wait for navigation to finish. Capture the last visible frame.
  await page.evaluate(() => {
    window.addEventListener(
      'pagehide',
      () =>
        // biome-ignore lint/performance/useDomNodeTextContent: textContent includes the hidden catalogue.
        sessionStorage.setItem('outgoing-text', document.body.innerText.trim()),
      { once: true },
    )
  })

  await sources.press('Enter')

  await expect(page.getByRole('textbox', { name: 'Arabic word' })).toBeVisible()
  expect(
    await page.evaluate(() => sessionStorage.getItem('outgoing-text')),
  ).toBe('Opening…')
  await expect(page.getByText('Opening…')).toBeHidden()

  await page.goBack()

  await expect(sources).toBeVisible()
})

test('restores the catalogue when the browser receives no replacement document', async ({
  page,
}) => {
  await page.clock.install()
  await page.route('**/quran-translation-grammar/', (route) =>
    route.fulfill({ status: 204 }),
  )

  await page.goto('./')
  const sources = page.getByRole('link', { name: /Quran Word Sources/ })
  const response = page.waitForResponse('**/quran-translation-grammar/')

  await sources.press('Enter')
  await response
  await page.clock.fastForward(15_000)

  await expect(sources).toBeVisible()
})

test('opens Quran Word Sources by keyboard and keeps search accessible after reload', async ({
  page,
}) => {
  await mockQuranContent(page)
  await page.goto('./')

  await expect(page.getByRole('heading', { name: 'Prototypes' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Prototypes' })).toBeVisible()
  // Browser risk: production styles, native Tab order and Enter navigation at both viewport sizes.
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true)

  await page.keyboard.press('Tab')
  const pageMenu = page.getByRole('button', {
    name: 'Page menu',
    expanded: false,
  })
  await expect(pageMenu).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('link', { name: 'Home', exact: true }),
  ).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('link', { name: 'Sign in', exact: true }),
  ).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(pageMenu).toBeFocused()

  const investigations = page.getByRole('navigation', {
    name: 'Technology investigations',
  })
  const sources = investigations.getByRole('link', {
    name: /Quran Word Sources/,
  })

  for (const link of await page
    .getByRole('navigation')
    .getByRole('link')
    .all()) {
    await page.keyboard.press('Tab')
    await expect(link).toBeFocused()

    if (await link.and(sources).count()) break
  }

  await expect(sources).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/quran-translation-grammar\/$/)
  await expect(page).toHaveTitle('Quran Word Sources')
  const field = page.getByRole('textbox', { name: 'Arabic word' })
  await expect(field).toBeVisible()
  await page.reload()
  await expect(field).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

  await field.fill('بِسْمِ')
  await field.press('Enter')

  await expect(page.getByText('Stem · Noun')).toBeVisible()
  await expect(
    page.getByRole('combobox', { name: 'Occurrences of بِسْمِ' }),
  ).toHaveValue('1:1:1')
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
})

test('keeps an English translation and Arabic tafsir readable with enlarged text on a narrow screen', async ({
  page,
}) => {
  await mockQuranContent(page)
  await page.route('**/quran-com-content-explorer/study?*', (route) => {
    const params = new URL(route.request().url()).searchParams
    const view = params.get('view')

    return route.fulfill({
      json: {
        view,
        ayah: params.get('ayah'),
        path: 'study',
        environment: 'prelive',
        items: [
          view === '20'
            ? {
                id: view,
                title: 'Saheeh International',
                lang: 'en',
                text: 'Sample translation',
              }
            : { id: view, title: 'ابن كثير', lang: 'ar', text: 'نص تجريبي' },
        ],
      },
    })
  })

  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('./quran-translation-grammar/')
  await page.addStyleTag({ content: 'html { font-size: 200% }' })
  await page.getByRole('button', { name: 'Try بسم' }).click()
  await page.getByText('Translations and tafsir').click()
  await page.getByRole('combobox', { name: 'Translation' }).selectOption('20')
  await page.getByRole('combobox', { name: 'Tafsir' }).selectOption('14')

  await expect(page.getByText('Sample translation')).toBeVisible()
  await expect(page.getByText('نص تجريبي')).toBeVisible()
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
})
