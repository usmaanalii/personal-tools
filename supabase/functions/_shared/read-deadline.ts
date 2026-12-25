export const defaultReadTimeoutMs = 8_000

export function createReadSignal(
  caller: AbortSignal,
  timeoutMs = defaultReadTimeoutMs,
) {
  return AbortSignal.any([caller, AbortSignal.timeout(timeoutMs)])
}

export async function waitForSource<T>(
  work: Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (!signal) return work

  const { promise: cancelled, reject } = Promise.withResolvers<never>()
  const cancel = () => reject(signal.reason)
  signal.addEventListener('abort', cancel, { once: true })
  if (signal.aborted) cancel()

  try {
    return await Promise.race([cancelled, work])
  } finally {
    signal.removeEventListener('abort', cancel)
  }
}
