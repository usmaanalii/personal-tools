import { expect, test } from 'vitest'
import { getMeaningChoices, orderChoices } from './meaning-choices'

test('offers distinct alternatives for “the people”', () => {
  const choices = getMeaningChoices('the people')

  expect(new Set(choices)).toEqual(
    new Set(['the earth', 'the people', 'the sky']),
  )
})

test('offers three distinct choices for common actions, names and descriptions', () => {
  const meanings = [
    'we worship',
    'the Most Merciful',
    'they believe',
    'great',
    'Musa',
    'the mountains',
  ]

  for (const meaning of meanings) {
    const choices = getMeaningChoices(meaning)

    expect(choices).toEqual(expect.arrayContaining([meaning]))
    expect(new Set(choices).size).toBe(3)
  }
})

test('varies the position of a meaning while keeping all three options', () => {
  const choices = ['their hearts', 'their hearing', 'their vision']

  const orders = [0, 0.5, 0.99].map((draw) => orderChoices(choices, draw))

  expect(new Set(orders.map((order) => order.indexOf('their hearts')))).toEqual(
    new Set([0, 1, 2]),
  )

  for (const order of orders) {
    expect(order).toHaveLength(choices.length)
    expect(new Set(order)).toEqual(new Set(choices))
  }
})
