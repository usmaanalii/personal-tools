import { z } from 'zod'
import { stations, type Setup } from './equipment.ts'

const positions = z.array(
  z.strictObject({ label: z.string(), weight: z.number().optional() }),
)
const mode = z.enum(['stack', 'assistance', 'band', 'bodyweight', 'added'])
const inventorySchema = z.strictObject({
  version: z.int().positive(),
  station: z.string(),
  unit: z.enum(['kg', 'lb']),
  basis: z.string(),
  positions,
  additions: z.array(
    z.strictObject({
      station: z.string(),
      weight: z.number().positive(),
      quantity: z.int().min(0).max(100),
      availability: z.enum(['always', 'occasional', 'unavailable']),
    }),
  ),
})

export function getAvailable(input: unknown) {
  const { version, station, unit, basis, positions, additions } =
    inventorySchema.parse(input)
  const base = positions.flatMap(({ label, weight }) =>
    weight === undefined
      ? []
      : [
          {
            version,
            station,
            unit,
            basis,
            label,
            stack: weight,
            addition: 0,
            confirm: false,
          },
        ],
  )

  return additions
    .filter(
      (item) => item.station === station && item.availability !== 'unavailable',
    )
    .reduce(
      (options, item) =>
        options.flatMap((row) =>
          Array.from({ length: item.quantity + 1 }, (_, i) => ({
            ...row,
            addition: row.addition + i * item.weight,
            confirm:
              row.confirm || (i > 0 && item.availability === 'occasional'),
          })),
        ),
      base,
    )
}

export function getNextPosition(
  stack: z.infer<typeof positions>,
  label: string,
  resistance: z.infer<typeof mode>,
) {
  const index = stack.findIndex((row) => row.label === label)

  if (index < 0 || resistance === 'bodyweight') return undefined

  return stack[index + (resistance === 'assistance' ? -1 : 1)]
}

export const selection = z.strictObject({
  ids: z.array(z.string()),
  calculated: z.number(),
  stack: z.number(),
  addition: z.number(),
  version: z.number(),
})

function getStack(setup: Setup, kg: number) {
  const step = stations[setup.station].step
  const near = Math.floor(kg / step)

  return Array.from({ length: 9 }, (_, index) => (near - 4 + index) * step)
    .filter(
      (weight) =>
        weight > 0 &&
        (setup.station !== 'west:4' || weight <= 30 || weight >= 37.5),
    )
    .map((weight) => ({ weight, label: String(weight) }))
}

export function getEquipmentStep(setup: Setup, kg: number) {
  const stack = getStack(setup, kg)

  return (
    getNextPosition(stack, String(kg), 'stack')?.weight ??
    stack.find((row) => row.weight > kg)?.weight ??
    kg
  )
}

export function getOptions(setup: Setup, kg: number) {
  const positions = getStack(setup, kg)
  const { station, unit, basis } = setup
  const additions =
    station === 'central:1'
      ? [{ station, weight: 2.5, availability: 'occasional', quantity: 1 }]
      : []
  const options = getAvailable({
    positions,
    version: 1,
    station,
    unit,
    basis,
    additions,
  })
  const exact = options.find((row) => row.stack + row.addition === kg)
  const stack = options.filter((row) => !row.addition)

  if (exact && !exact.confirm) return []

  return [
    exact,
    stack.findLast((row) => row.stack < kg),
    stack.find((row) => row.stack > kg),
  ].filter((row) => row !== undefined)
}
