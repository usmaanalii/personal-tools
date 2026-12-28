import type {
  MushafLine,
  MushafToken,
} from '../src/features/mushaf/mushaf-source'

function getTokenText({ ref, text }: MushafToken) {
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
    readonly { readonly type: MushafLine['type']; readonly text: string }[]
  >((blocks, line) => {
    const previous = blocks.at(-1)
    const text = getLineText(line)

    if (previous?.type === 'ayah' && line.type === 'ayah')
      return [
        ...blocks.slice(0, -1),
        { type: line.type, text: `${previous.text} ${text}` },
      ]

    return blocks.concat({ type: line.type, text })
  }, [])
}
