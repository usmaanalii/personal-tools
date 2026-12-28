import type {
  MushafLine,
  MushafToken,
} from '../src/features/mushaf/mushaf-source'

export function getTokenText({ ref, text }: MushafToken) {
  if (ref) return text

  const digits = text.replace(/\d/gu, (digit) =>
    '٠١٢٣٤٥٦٧٨٩'.charAt(Number(digit)),
  )

  return `۝${digits}`
}

function getLineText(line: MushafLine) {
  switch (line.type) {
    case 'surah_name':
      return line.text
    case 'basmallah':
      return 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ'
    case 'ayah':
      return line.tokens.map(getTokenText).join(' ')
  }
}

export function getReadingBlocks(lines: readonly MushafLine[]) {
  return lines.reduce<
    readonly {
      readonly type: MushafLine['type']
      readonly text: string
      readonly tokens: readonly MushafToken[]
    }[]
  >((blocks, line) => {
    const previous = blocks.at(-1)
    const text = getLineText(line)
    const tokens = line.type === 'ayah' ? line.tokens : []

    if (previous?.type === 'ayah' && line.type === 'ayah')
      return [
        ...blocks.slice(0, -1),
        {
          type: line.type,
          text: `${previous.text} ${text}`,
          tokens: previous.tokens.concat(tokens),
        },
      ]

    return blocks.concat({ type: line.type, text, tokens })
  }, [])
}
