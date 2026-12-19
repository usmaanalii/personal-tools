'use client'

import { useEffect, useRef } from 'react'

export function AccountDeletedNotice() {
  const message = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    message.current?.focus()
  }, [])

  return (
    <p id="account" ref={message} role="status" tabIndex={-1}>
      Account deleted.
    </p>
  )
}
