import type { ComponentProps, ReactNode } from 'react'
import {
  PrototypeTitleRow,
  PrototypeToolbarSlot,
} from '../src/app/prototype-layout'
import { PrototypeLogo } from '../src/app/prototype-logo'

export function WordSourcesHeader({
  children,
  ...menu
}: Pick<ComponentProps<typeof PrototypeTitleRow>, 'triggerRef'> & {
  readonly children?: ReactNode
}) {
  return (
    <header className="mb-4">
      <PrototypeTitleRow
        {...menu}
        showLibrary={false}
        links={
          <>
            {children}

            <PrototypeToolbarSlot />
          </>
        }
      >
        <div className="flex items-center gap-3">
          <PrototypeLogo
            name="translation"
            className="size-9 shrink-0 max-[23rem]:size-7"
          />

          <div>
            <h1 className="m-0 font-ui-heading text-xl font-bold leading-tight sm:text-3xl">
              Quran Word Sources
            </h1>

            <p className="m-0 text-sm text-ui-muted">Tech investigation</p>
          </div>
        </div>
      </PrototypeTitleRow>
    </header>
  )
}
