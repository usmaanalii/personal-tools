import { clear, createStore, get, keys, set } from 'idb-keyval'

const store = createStore('recitation-trial', 'assets')
// Keep each IndexedDB write small even for the 174 MB model.
const blockSize = 4 * 1024 * 1024

export function remove() {
  return clear(store)
}

async function size(url: string) {
  const length = await get<unknown>(url, store)
  if (
    typeof length !== 'number' ||
    !Number.isSafeInteger(length) ||
    length <= 0
  )
    return 0
  return length
}

export async function available(urls: readonly string[]) {
  const stored = new Set(await keys<string>(store))
  for (const url of urls) {
    const length = await size(url)
    if (!length) return false
    for (let offset = 0; offset < length; offset += blockSize) {
      if (!stored.has(`${url}#${offset}`)) return false
    }
  }
  return true
}

export async function save(
  url: string,
  bytes: number,
  body: ReadableStream<Uint8Array>,
  report: (received: number) => void,
  signal: AbortSignal,
) {
  const reader = body.getReader()
  let block = new Uint8Array(Math.min(bytes, blockSize))
  let written = 0
  let filled = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      signal.throwIfAborted()
      if (done) break
      if (written + filled + value.length > bytes)
        throw new Error('Oversized asset')
      for (let i = 0; i < value.length; ) {
        const length = Math.min(value.length - i, block.length - filled)
        block.set(value.subarray(i, i + length), filled)
        filled += length
        i += length
        if (filled === block.length) {
          await set(`${url}#${written}`, block.buffer, store)
          signal.throwIfAborted()
          written += filled
          filled = 0
          block = new Uint8Array(Math.min(bytes - written, blockSize))
        }
      }
      report(value.length)
    }
    if (written !== bytes) throw new Error('Incomplete asset')
    await set(url, bytes, store)
  } finally {
    await reader.cancel()
  }
}

export function releaseBuffer(buffer: ArrayBuffer) {
  if ('transfer' in buffer && typeof buffer.transfer === 'function')
    buffer.transfer(0)
}

export async function load(url: string) {
  const length = await size(url)
  if (!length) throw new Error('Missing asset')
  const data = new Uint8Array(length)
  for (let offset = 0; offset < length; offset += blockSize) {
    const block = await get<unknown>(`${url}#${offset}`, store)
    if (
      !(block instanceof ArrayBuffer) ||
      block.byteLength !== Math.min(blockSize, length - offset)
    )
      throw new Error('Incomplete asset')

    data.set(new Uint8Array(block), offset)
    releaseBuffer(block)
  }

  return data.buffer
}
