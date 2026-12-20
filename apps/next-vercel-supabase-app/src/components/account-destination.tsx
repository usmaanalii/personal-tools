'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

export function AccountDestination({
  href,
  children,
}: {
  readonly href: string
  readonly children: ReactNode
}) {
  return usePathname() === href ? null : children
}
