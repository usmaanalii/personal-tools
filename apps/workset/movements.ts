// A movement is the repeatable exercise, including its implement and setup.
// The exact source label remains the variant ID and owns the recorded sets.
const sessionTag =
  /^(?:deload|pyramid|rest[ -]pause|drop[ -]?sets?|warm[ -]?up|1rm|555|531|333)$/i

function target(text: string) {
  const clean = text
    .trim()
    .toLowerCase()
    .replace(/\s*reps?$/, '')
    .replace(/[–—−]/g, '-')
    .replace(/×/g, 'x')
    .replace(/\s+/g, '')
  // A pin number or an angle must not supersede an explicit range.
  return /^[1-9]\d?(?:[-x][1-9]\d?|\+)?$/.test(clean) ? clean : ''
}

export function nameForRange(movement: string, range = '') {
  const value = target(range) || range.trim()
  return value ? movement.trim() + ' (' + value + ')' : movement.trim()
}

function splitLabel(name: string) {
  const tags: string[] = []
  const base = name
    .replace(/\(([^()]+)(?:\)|$)/g, (whole, tag: string) => {
      const text = tag.trim()
      // Some exported ranges have a missing closing parenthesis.
      if (!whole.endsWith(')') && !target(text)) return whole
      if (text) tags.push(text)
      return ' '
    })
    .replace(/\*+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(
      /\s+(\d{1,2}\s*[-–—−x×]\s*\d{1,2}(?:\s*reps?)?|\d{1,2}\s*reps?)$/i,
      (whole, text: string) => {
        if (!target(text)) return whole
        tags.push(text)
        return ''
      },
    )
  const targets = tags.map(target)
  const repTarget =
    targets.find((value) => /[-x+]/.test(value)) || targets.find(Boolean) || ''
  return {
    base,
    repTarget,
    setupTags: tags.filter(
      (_, index) => !targets[index] || targets[index] !== repTarget,
    ),
  }
}

export function labelParts(name: string) {
  const { repTarget, setupTags } = splitLabel(name)
  return { repTarget, setupTags }
}

const abbreviations = new Set([
  'ATG',
  'CT',
  'EZ',
  'GHR',
  'MHG',
  'RLDL',
  'ROM',
  'SLDL',
  'BTB',
])

function cleanName(value: string) {
  return value
    .toLowerCase()
    .replace(/\bdumbbells?\b|\bdumbells?\b|\bdb\b/g, 'dumbbell')
    .replace(/\bkettlebells\b/g, 'kettlebell')
    .replace(/\bcabel\b/g, 'cable')
    .replace(/\blateral eaise\b/g, 'lateral raise')
    .replace(/\bseater lateral\b/g, 'seated lateral')
    .replace(/\bstraigh arm\b/g, 'straight arm')
    .replace(
      /\b(curl|deadlift|dip|extension|lunge|pull|pulldown|raise|squat|thrust)s\b/g,
      '$1',
    )
    .replace(/\b(pull|push|chin)[ -]?ups?\b/g, '$1-up')
    .replace(/\bcgbp\b/g, 'close grip bench press')
    .replace(/\brdl\b/g, 'romanian deadlift')
    .replace(/^paused$/, 'pause')
    .replace(/^45 degree angle$/, '45 degrees')
    .replace(/[a-z]+/g, (word) =>
      abbreviations.has(word.toUpperCase())
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
}

// Lift common setup words into the same position whether they were in the
// name or in parentheses. Unfamiliar tags stay visible and distinct.
const prefixes = [
  'Incline',
  'Decline',
  'Seated',
  'Standing',
  'Lying',
  'Assisted',
  'Dumbbell',
  'Barbell',
  'Kettlebell',
  'Cable',
  'Machine',
]

function movementName(base: string, setupTags: string[]) {
  const tags = new Set(
    setupTags
      .filter((tag) => !sessionTag.test(tag) && !target(tag))
      .map(cleanName),
  )
  let name = cleanName(base)
  for (const prefix of prefixes.toReversed()) {
    if (!tags.delete(prefix) || name.split(' ').includes(prefix)) continue
    name = prefix + ' ' + name
  }
  name = name
    .replace(/^Dumbbell (Incline|Decline) /, '$1 Dumbbell ')
    .replace(/^(Incline|Decline) Dumbbell Press$/, '$1 Dumbbell Bench Press')
    .replace(/^(Lateral Raise|Row|Shoulder Press) Machine$/, 'Machine $1')
  for (const tag of [...tags].sort()) name += ' (' + tag + ')'
  return name.trim()
}

export function parseMovement(name: string) {
  const { base, repTarget, setupTags } = splitLabel(name)
  const familyName =
    movementName(base, setupTags) || name.trim() || 'Untitled Exercise'
  return { familyName, repTarget, setupTags }
}

export function inferFamily(name: string) {
  return parseMovement(name).familyName
}
