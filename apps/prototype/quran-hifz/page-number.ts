import { validPage } from '@prototype/src/features/mushaf/mushaf-pages'

function getBands(
  start: number,
  end: number,
  occupied: (index: number) => boolean,
) {
  const bands = []
  let index = start

  while (index < end) {
    while (index < end && !occupied(index)) index++

    const first = index

    while (index < end && occupied(index)) index++

    if (first < index) bands.push({ first, end: index })
  }

  return bands
}

function getDigits({ width, height, data }: ImageData) {
  const dark = (x: number, y: number) =>
    (data[(y * width + x) * 4 + 1] ?? 255) < 155
  const margin = Math.round(width * 0.02)
  const rows = getBands(0, height, (y) => {
    for (let x = margin; x < width - margin; x++) {
      if (dark(x, y)) return true
    }

    return false
  })
  const row = rows.at(-1)

  if (!row) return []

  const columns = getBands(margin, width - margin, (x) => {
    for (let y = row.first; y < row.end; y++) {
      if (dark(x, y)) return true
    }

    return false
  })

  if (columns.length > 3) return []

  return columns.map((column) => {
    const digitRows = getBands(row.first, row.end, (y) => {
      for (let x = column.first; x < column.end; x++) {
        if (dark(x, y)) return true
      }

      return false
    })
    const top = digitRows[0]?.first ?? row.first
    const w = column.end - column.first
    const h = (digitRows.at(-1)?.end ?? row.end) - top
    const cells = Array.from({ length: 12 * 18 }, (_, index) => {
      const x = column.first + Math.floor((((index % 12) + 0.5) * w) / 12)
      const y = top + Math.floor(((Math.floor(index / 12) + 0.5) * h) / 18)

      return (data[(y * width + x) * 4 + 1] ?? 255) / 255
    })

    return { cells, aspect: w / h, height: h }
  })
}

export function readPageNumber(context: CanvasRenderingContext2D) {
  const { width, height } = context.canvas
  const depth = Math.ceil(height * 0.13)
  const digits = getDigits(
    context.getImageData(0, height - depth, width, depth),
  )
  const size = digits[0]?.height

  if (!size || size < width * 0.015 || size > width * 0.05) return

  const canvas = document.createElement('canvas')
  canvas.width = size * 2
  canvas.height = size * 2
  const sample = canvas.getContext('2d', { willReadFrequently: true })

  if (!sample) return

  const templates = Array.from('0123456789', (digit) =>
    [-1, 0, 1].map((offset) => {
      sample.fillStyle = 'white'
      sample.fillRect(0, 0, canvas.width, canvas.height)
      sample.fillStyle = 'black'
      sample.font = `${Math.round(size * 1.4) + offset}px Arial, sans-serif`
      sample.fillText(digit, Math.floor(size / 4), Math.floor(size * 1.5))

      return getDigits(
        sample.getImageData(0, 0, canvas.width, canvas.height),
      )[0]
    }),
  )
  const number = digits
    .map(({ cells, aspect }) => {
      const scores = templates
        .map((variants, digit) => {
          const errors = variants.map((template) => {
            if (!template) return Infinity

            const difference = cells.reduce(
              (sum, ink, i) => sum + Math.abs(ink - (template.cells[i] ?? 0)),
              0,
            )

            return (
              difference / cells.length +
              Math.abs(aspect - template.aspect) * 0.3
            )
          })

          return { digit, error: Math.min(...errors) }
        })
        .sort((a, b) => a.error - b.error)
      const [best, next] = scores

      if (
        !best ||
        !next ||
        best.error > 0.32 ||
        next.error - best.error < 0.015
      )
        return '?'

      return best.digit
    })
    .join('')

  return validPage(Number(number)) ? number : undefined
}
