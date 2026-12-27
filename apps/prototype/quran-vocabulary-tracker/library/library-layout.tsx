import { vocabularyTypeClassName } from '../vocabulary-type'
import type { ReactNode } from 'react'
import { StudyHeader, StudyNavigation } from '../study-navigation'
import { PrototypePageMenu } from '../../src/app/prototype-layout'

export function LibraryLayout({ children }: { readonly children: ReactNode }) {
  return (
    <div
      className={`${vocabularyTypeClassName} flex min-h-dvh flex-col bg-[#f8faf5] text-[#152821]`}
    >
      <StudyHeader>
        <PrototypePageMenu />
      </StudyHeader>

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-4">
        <h1 className="m-0 mb-3 text-2xl font-semibold">Vocabulary</h1>

        {children}
      </main>

      <StudyNavigation current="Vocabulary" />
    </div>
  )
}
