// Only group checked QUL meanings. Similar spellings can have different translations.
const groups: readonly (readonly [string, string, string])[] = [
  ['their hearts', 'their hearing', 'their vision'],
  ['the people', 'the sky', 'the earth'],
  ['your Lord', 'their Lord', 'Our Lord'],
  ['for you', 'for them', 'for him'],
  ['to you', 'to him', 'to them'],
  ['they', 'we', 'you'],
  ['He said', 'They said', 'We said'],
  ['believe', 'disbelieve', 'know'],
  ['believed', 'disbelieved', 'said'],
  ['great', 'painful', 'clear'],
  ['the prayer', 'the punishment', 'the truth'],
  ['the Book', 'the Fire', 'the heavens'],
  ['the believers', 'the wrongdoers', 'the Angels'],
  ['We believed', 'We created', 'We sent down'],
  ['Say', 'Believe', 'Remember'],
  ['their fingers', 'their ears', 'their eyes'],
  ['the night', 'the day', 'the Hour'],
  ['the sun', 'the moon', 'the stars'],
  ['the mountains', 'the rivers', 'the sea'],
  ['a punishment', 'a sign', 'a people'],
  ['the world', 'the Hereafter', 'the Day'],
  ['they say', 'they know', 'they spend'],
  ['or', 'except', 'and not'],
  ['He wills', 'He knows', 'He created'],
  ['Musa', 'Ibrahim', 'Isa'],
  ['they believe', 'they disbelieve', 'they fear'],
  ['Indeed, We', 'Indeed, I', 'indeed they'],
  ['in Allah', 'in it', 'in the unseen'],
  ['the Most Gracious', 'the Last', 'the All-Knowing'],
  ['we worship', 'we ask for help', 'we believe'],
  ['(is) a punishment', '(is) a disease', '(is) a veil'],
  ['the Most Merciful', 'the All-Hearing', 'the Wise'],
]

export function orderChoices(choices: readonly string[], draw: number) {
  const start = Math.floor(draw * choices.length)

  return [...choices.slice(start), ...choices.slice(0, start)]
}

export function getMeaningChoices(meaning: string | undefined) {
  if (!meaning) return

  return groups.find((group) => group.includes(meaning))
}
