import { z } from 'zod'

export const stations = {
  rack: { name: 'Rack', gym: 'Central Gym', step: 2.5 },
  'central:2': { name: 'Tower 2', gym: 'Central Gym', step: 2.5 },
  'central:1': { name: 'Tower 1', gym: 'Central Gym', step: 5 },
  'west:4': { name: 'Cable 4', gym: 'West Gym', step: 2.5 },
}

const pause = z.strictObject({
  phase: z.string().min(1),
  position: z.string().min(1),
  seconds: z.number().positive(),
  every: z.int().positive(),
})

function getPauseKey(value: z.infer<typeof pause>) {
  return JSON.stringify([
    value.phase,
    value.position,
    value.seconds,
    value.every,
  ])
}

export const setupSchema = z.strictObject({
  pauses: z
    .array(pause)
    .transform((items) =>
      Array.from(
        new Map(items.map((item) => [getPauseKey(item), item])).values(),
      ),
    )
    .default([]),
  stanceId: z.string().min(1).optional(),
  supportId: z.string().min(1).optional(),
  positionId: z.string().min(1).optional(),
  coordination: z.string().min(1).optional(),
  rangeId: z.string().min(1).optional(),
  tempoId: z.string().min(1).optional(),
  leverageId: z.string().min(1).optional(),
  angleId: z.string().min(1).optional(),
  exercise: z.string().min(1).default('cable-lat-pulldown'),
  basis: z.string().min(1).default('stack'),
  unit: z.string().min(1).default('kg'),
  cableCount: z.int().positive().default(1),
  stackCount: z.int().positive().default(1),
  attachmentCount: z.int().positive().default(1),
  role: z.string().min(1).default('upper-a:pull'),
  attachment: z.enum(['multi', 'lat', 'parallel']).default('multi'),
  station: z.enum(['central:2', 'central:1', 'west:4', 'rack']),
  width: z.enum(['Close', 'Medium', 'Wide']).default('Wide'),
  palms: z.enum(['Neutral', 'Overhand', 'Underhand']).default('Neutral'),
  cue: z.string().default(''),
})
export type Setup = z.infer<typeof setupSchema>
export const original = setupSchema.parse({ station: 'central:2' })

export const attachments = {
  multi: 'Multi-grip bar',
  lat: 'Lat bar',
  parallel: 'Parallel handle',
}

export function getAttachment(setup: Setup) {
  if (setup.station === 'rack') return 'Barbell · Total'

  return attachments[setup.attachment]
}

export function getDescription(setup: Setup) {
  return `${getLabel(setup)} · ${getAttachment(setup)}`
}

export function selectAttachment(
  setup: Setup,
  attachment: Setup['attachment'],
): Setup {
  if (attachment === 'parallel')
    return { ...setup, attachment, width: 'Close', palms: 'Neutral' }

  if (attachment === 'lat' && setup.palms === 'Neutral')
    return { ...setup, attachment, palms: 'Overhand' }

  return { ...setup, attachment }
}

export function getLabel(setup: Setup) {
  if (setup.station === 'rack') return 'Rack'

  return `${stations[setup.station].name} · ${setup.width} ${setup.palms.toLowerCase()}`
}

export const historySchema = setupSchema.extend({
  width: setupSchema.shape.width.unwrap(),
  palms: setupSchema.shape.palms.unwrap(),
  basis: setupSchema.shape.basis.unwrap(),
  resistance: z.string().min(1).optional(),
  assistance: z.number().nonnegative().optional(),
  horns: z.record(z.string().min(1), z.number().nonnegative()).optional(),
  family: z.string().optional(),
  emphasis: z.string().optional(),
  variationId: z.string().min(1).optional(),
  degrees: z.number().optional(),
  station: z.string().min(1),
  stationName: z.string().optional(),
  model: z.string().optional(),
  attachment: z.string().min(1),
})
type HistorySetup = z.infer<typeof historySchema>
const dimensions = historySchema
  .omit({
    cue: true,
    pauses: true,
    stationName: true,
    model: true,
    family: true,
    emphasis: true,
    degrees: true,
    assistance: true,
    horns: true,
  })
  .keyof().options

export function matches(a: HistorySetup, b: HistorySetup) {
  if (!a.angleId && a.degrees !== b.degrees) return false

  const positions = Object.keys(a.horns ?? {})

  if (
    positions.length !== Object.keys(b.horns ?? {}).length ||
    positions.some((id) => !Object.hasOwn(b.horns ?? {}, id))
  )
    return false

  return (
    dimensions.every((field) => a[field] === b[field]) &&
    a.pauses.length === b.pauses.length &&
    a.pauses.every((item) =>
      b.pauses.some((other) => getPauseKey(item) === getPauseKey(other)),
    )
  )
}

export const profiles = [
  { equipment: original, kg: 50, reps: [8, 8, 7] },
  { equipment: { ...original, width: 'Medium' }, kg: 47.5, reps: [8, 7, 6] },
  {
    equipment: { ...original, width: 'Close', palms: 'Underhand' },
    kg: 45,
    reps: [8, 7, 7],
  },
  { equipment: { ...original, station: 'west:4' }, kg: 37.5, reps: [8, 7, 6] },
  { equipment: { ...original, station: 'central:1' }, kg: 40, reps: [8, 7, 6] },
  {
    equipment: { ...original, station: 'central:1', width: 'Close' },
    kg: 45,
    reps: [8, 8, 7],
  },
  { equipment: { ...original, width: 'Close' }, kg: 55, reps: [8, 8, 7] },
  { equipment: selectAttachment(original, 'lat'), kg: 42.5, reps: [8, 7, 7] },
  {
    equipment: selectAttachment({ ...original, station: 'central:1' }, 'lat'),
    kg: 35,
    reps: [8, 7, 6],
  },
  {
    equipment: selectAttachment(original, 'parallel'),
    kg: 52.5,
    reps: [8, 8, 6],
  },
] satisfies { equipment: Setup; kg: number; reps: number[] }[]
