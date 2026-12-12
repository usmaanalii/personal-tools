import './globals.css'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'

export const metadata: Metadata = {
  title: 'Next.js connection lab',
  description: 'A small Next.js app for checking a live Supabase connection.',
}

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="en"
      className="box-border scheme-light font-ui-body **:box-border"
    >
      <body className="m-0 bg-ui-background leading-[1.6] text-ui-foreground">
        {children}
      </body>
    </html>
  )
}
