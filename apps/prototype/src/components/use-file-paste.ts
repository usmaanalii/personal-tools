import { useEffectEvent, useLayoutEffect } from 'react'

export function useFilePaste(
  onPaste: (files: readonly File[], event: ClipboardEvent) => void,
) {
  const receive = useEffectEvent(onPaste)

  useLayoutEffect(() => {
    function paste(event: ClipboardEvent) {
      const files = event.clipboardData?.files

      if (files?.length) receive(Array.from(files), event)
    }

    window.addEventListener('paste', paste)

    return () => window.removeEventListener('paste', paste)
  }, [])
}
