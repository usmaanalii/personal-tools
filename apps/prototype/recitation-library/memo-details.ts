// Skip the media payload. MP4 boxes carry their size including the header.
async function findBox(parent: Blob, name: string) {
  let offset = 0

  while (offset + 8 <= parent.size) {
    const header = new DataView(
      await parent.slice(offset, offset + 8).arrayBuffer(),
    )
    const size = header.getUint32(0)
    const type = new TextDecoder().decode(header.buffer.slice(4))

    if (size < 8 || offset + size > parent.size) return undefined
    if (type === name) return parent.slice(offset + 8, offset + size)

    offset += size
  }

  return undefined
}

async function getDate(movie: Blob) {
  const header = await findBox(movie, 'mvhd')

  if (!header || header.size < 12) return ''

  const data = new DataView(await header.slice(0, 12).arrayBuffer())
  const seconds =
    data.getUint8(0) === 1 ? Number(data.getBigUint64(4)) : data.getUint32(4)
  const date = new Date(Date.UTC(1904, 0, 1) + seconds * 1000)

  return seconds && Number.isFinite(date.getTime())
    ? date.toISOString().slice(0, 10)
    : ''
}

async function getPlace(movie: Blob) {
  const user = await findBox(movie, 'udta')
  const location = user && (await findBox(user, 'loci'))

  if (!location || location.size < 16) return ''

  const data = new DataView(await location.slice(0, 16).arrayBuffer())

  if (data.getUint8(6) !== 0) return ''

  const longitude = data.getInt32(8) / 65536
  const latitude = data.getInt32(12) / 65536

  return `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`
}

export async function readMemoDetails(file: File) {
  const movie = await findBox(file, 'moov')

  if (!movie) return { date: '', place: '' }

  const [date, place] = await Promise.all([getDate(movie), getPlace(movie)])

  return { date, place }
}
