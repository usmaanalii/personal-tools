const verseLineNumbers = [
  [2, 2, 2, 2, 2],
  [3, 3, 3, 3, 3],
  [4, 4, 4],
  [4, 4, 4, 4],
  [5, 5, 5, 5, 5],
  [5, 6, 6, 6],
  [6, 6, 6, 7, 7, 7, 7, 8, 8, 8],
]

export function makePageOneResponse() {
  const verseStarts = [0, 5, 10, 13, 17, 22, 26]

  return {
    pagination: { next_page: null },
    verses: verseLineNumbers.map((lines, verseIndex) => ({
      verse_key: `1:${verseIndex + 1}`,
      words: lines.map((line, index) => {
        const marker = index === lines.length - 1

        return {
          page_number: 1,
          line_number: line,
          position: index + 1,
          char_type_name: marker ? 'end' : 'word',
          code_v2: String.fromCharCode(
            0xfc41 + (verseStarts[verseIndex] ?? 0) + index,
          ),
          text_qpc_hafs: marker ? String(verseIndex + 1) : `كلمة ${index + 1}`,
        }
      }),
    })),
  }
}

export function makeRetainedPageOne(arabic: string) {
  const { verses } = makePageOneResponse()
  const positionedTokens = verses.flatMap(({ verse_key, words }, verseIndex) =>
    words.map((word) => ({
      line: word.line_number,
      token:
        word.char_type_name === 'end'
          ? { kind: 'end', glyph: word.code_v2, verseNumber: verseIndex + 1 }
          : {
              kind: 'word',
              glyph: word.code_v2,
              reference: `${verse_key}:${word.position}`,
              arabic,
            },
    })),
  )
  const lineNumbers = new Set(positionedTokens.map(({ line }) => line))
  const lines = Array.from(lineNumbers, (number) => ({
    number,
    tokens: positionedTokens
      .filter(({ line }) => line === number)
      .map(({ token }) => token),
  }))

  return { lines }
}
