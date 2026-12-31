import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import type { ReadingAccount } from '../src/app/reading-settings'
import { readerAuth } from '../quran-vocabulary-tracker/test-utils/vocabulary-learning'
import { renderAtPath } from '../src/app/test-utils/render-at-path'

function openProfile(save: ReadingAccount['reading']['save'] = async () => {}) {
  const user = userEvent.setup()

  renderAtPath(`${import.meta.env.BASE_URL}profile/`, {
    ...readerAuth,
    reading: {
      load: async () => ({ edition: 'qul-1405h', layout: 'strict' }),
      save,
    },
  })

  return user
}

it('explains the vocabulary restriction while Quran Foundation is selected', async () => {
  const user = openProfile()
  await user.click(await screen.findByRole('button', { name: 'Edit reading' }))
  const edition = screen.getByRole('combobox', { name: 'Mushaf edition' })
  const notice = 'Vocabulary practice and Review need a QUL edition.'

  await user.selectOptions(edition, 'Quran Foundation 1441H')

  expect(edition).toHaveAccessibleDescription(notice)
  expect(screen.getByText(notice)).toBeVisible()

  await user.selectOptions(edition, 'QUL 1421H')

  expect(screen.queryByText(notice)).not.toBeInTheDocument()
})

it('focuses the edition on edit and restores the saved layout and Edit focus on cancel', async () => {
  const user = openProfile()
  const edit = { name: 'Edit reading' }

  await user.click(await screen.findByRole('button', edit))

  expect(screen.getByRole('combobox', { name: 'Mushaf edition' })).toHaveFocus()
  expect(
    screen.getByRole('button', { name: 'Edit translation and tafsir' }),
  ).toBeDisabled()
  expect(
    screen.getByRole('radio', { name: 'Strict Mushaf' }),
  ).toHaveAccessibleDescription('Keep printed lines and word positions.')

  await user.tab()
  await user.keyboard('{ArrowRight}')

  expect(screen.getByRole('radio', { name: 'Adaptive' })).toBeChecked()

  await user.click(screen.getByRole('button', { name: 'Cancel' }))

  expect(screen.getByRole('button', edit)).toHaveFocus()
  expect(screen.getByText('Strict Mushaf')).toBeVisible()
  expect(screen.queryByText('Adaptive')).not.toBeInTheDocument()
})

it('keeps the tafsir after a failed save and clears the error when the reader changes the translation', async () => {
  const user = openProfile(async () => {
    throw new Error('Offline')
  })

  const edit = { name: 'Edit translation and tafsir' }
  const title = 'تفسير ابن عاشور – التحرير والتنوير'
  await user.click(await screen.findByRole('button', edit))
  const translation = screen.getByRole('combobox', { name: 'Translation' })
  const tafsir = screen.getByRole('combobox', { name: 'Tafsir' })

  expect(translation).toHaveFocus()

  await user.selectOptions(tafsir, title)
  await user.click(screen.getByRole('button', { name: 'Save changes' }))

  expect(await screen.findByRole('alert')).toBeVisible()
  expect(tafsir).toHaveDisplayValue(title)

  await user.selectOptions(translation, 'Saheeh International')

  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
  expect(tafsir).toHaveDisplayValue(title)
})
