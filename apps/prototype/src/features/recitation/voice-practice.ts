import type { MemorizationRange, MicrophoneOptions } from '@tilawa/core'
import { prepareMicrophone } from '@tilawa/core/web'
import { loadEngine } from './recognition'
import { getReadingUpdate, type ReadingPosition } from './reading-position'
import type { Plan } from './recall'

export async function prepareVoicePractice(
  report: (status: string) => void,
  signal: AbortSignal,
) {
  const engine = await loadEngine(report, signal)

  if (signal.aborted) {
    await engine.dispose()
    signal.throwIfAborted()
  }

  signal.addEventListener('abort', () => void engine.dispose(), { once: true })

  return async function listen(
    range: MemorizationRange,
    words: Plan['words'],
    round: AbortSignal,
    update: (change: (previous: ReadingPosition) => ReadingPosition) => void,
    onError: NonNullable<MicrophoneOptions['onError']>,
  ) {
    const session = engine.startMemorization(range)
    round.addEventListener('abort', () => session.dispose(), { once: true })
    const prepared = prepareMicrophone()
    round.addEventListener('abort', () => prepared.release(), { once: true })
    const stream = await prepared.stream

    if (round.aborted) return

    const tracks = stream.getAudioTracks()
    const unsubscribe = session.subscribe((event) => {
      if (
        round.aborted ||
        event.type !== 'position' ||
        tracks.some((track) => !track.enabled)
      )
        return

      update(getReadingUpdate({ words }, event).getPosition)
    })

    round.addEventListener('abort', unsubscribe, { once: true })
    await engine.listen(session, { prepared, onError })

    return (enabled: boolean) => {
      tracks.forEach((track) => {
        track.enabled = enabled
      })
    }
  }
}
