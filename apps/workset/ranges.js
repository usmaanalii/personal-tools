import { inferFamily, labelParts, nameForRange } from './movements.js'

// Range labels are parsed independently of the loads and reps actually logged.
export const rangePattern = String.raw`\s*[1-9][0-9]?(?:\s*(?:-|–|—|x|×)\s*[1-9][0-9]?|\+)?\s*`
const common = [
  '1',
  '3-5',
  '5-8',
  '6-8',
  '8-10',
  '8-12',
  '10-12',
  '12-15',
  '15-20',
]
const validRange = new RegExp('^' + rangePattern + '$')

export function rangeOptions(variants, movement, current = '') {
  const saved = new Set(
    variants.filter((v) => v.familyName === movement).map((v) => v.repTarget),
  )
  if (current) saved.add(current)
  const option = (range) =>
    `<option value="${range}"${range === current ? ' selected' : ''}>${range.replace('-', '–')}</option>`
  const known = [...saved]
    .filter((r) => r && validRange.test(r))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  return (
    '<option value="">No target</option>' +
    (known.length
      ? '<optgroup label="Saved ranges">' +
        known.map(option).join('') +
        '</optgroup>'
      : '') +
    '<optgroup label="Other ranges">' +
    common
      .filter((r) => !saved.has(r))
      .map(option)
      .join('') +
    '</optgroup><option value="custom">Custom…</option>'
  )
}

export function resolveRange(variants, input, range, previousName = '') {
  const raw = input.trim()
  const original = variants.find((v) => v.id === raw)
  const knownMovement = variants.find(
    (v) => v.familyName.toLowerCase() === raw.toLowerCase(),
  )
  const movement =
    knownMovement?.familyName ||
    original?.familyName ||
    (raw ? inferFamily(raw) : '')
  const requested = range ?? original?.repTarget ?? labelParts(raw).repTarget
  const repTarget = labelParts(nameForRange('Target', requested)).repTarget
  const matched = variants.filter(
    (v) => v.familyName === movement && v.repTarget === repTarget,
  )
  const selected =
    matched.find((v) => v.id === previousName) ??
    matched.find((v) => v.id === raw) ??
    matched.sort((a, b) => b.mostRecentDate.localeCompare(a.mostRecentDate))[0]
  const name =
    selected?.name ?? (movement ? nameForRange(movement, repTarget) : '')
  return {
    name,
    variantId: selected?.id ?? name,
    movement,
    repTarget,
    familyName: selected ? '' : movement,
  }
}
