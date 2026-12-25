import type { Session } from '@scratch-pages/auth'
import {
  AccountLink,
  AccountToolbar,
  ProfileLink,
  DialogRoot,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogClose,
} from '@scratch-pages/ui'
import {
  createContext,
  type ReactNode,
  useContext,
  useCallback,
  useRef,
  useState,
  useEffect,
} from 'react'
import { getProfileHref, getSignInHref } from './account-location'

export const guestSession = { status: 'guest' } satisfies Session
const AccountSession = createContext<Session | undefined>(guestSession)

export function usePrototypeSession() {
  return useContext(AccountSession)
}

export function PrototypeLayout({
  session,
  children,
}: {
  readonly session: Session | undefined
  readonly children: ReactNode
}) {
  return <AccountSession value={session}>{children}</AccountSession>
}

export function PrototypeTitleRow({
  children,
  links,
}: {
  readonly children: ReactNode
  readonly links?: ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-2 wrap-anywhere">
      {children}
      <PrototypePageMenu>{links}</PrototypePageMenu>
    </div>
  )
}

export function PrototypePageMenu({
  children = <PrototypeToolbarSlot />,
}: {
  readonly children?: ReactNode
}) {
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [anchor, setAnchor] = useState<DOMRect>()

  const updateAnchor = useCallback(() => {
    setAnchor(
      window.matchMedia?.('(min-width: 40rem)').matches
        ? trigger.current?.getBoundingClientRect()
        : undefined,
    )
  }, [])

  useEffect(() => {
    if (!open) return

    window.addEventListener('resize', updateAnchor)
    window.addEventListener('scroll', updateAnchor, true)

    return () => {
      window.removeEventListener('resize', updateAnchor)
      window.removeEventListener('scroll', updateAnchor, true)
    }
  }, [open, updateAnchor])

  return (
    <DialogRoot
      modal={!anchor}
      open={open}
      onOpenChange={(next) => {
        if (next) updateAnchor()
        setOpen(next)
      }}
    >
      <DialogTrigger
        ref={trigger}
        aria-label="Page menu"
        className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-ui-control border-0 bg-transparent px-2 font-[family-name:inherit] text-sm font-semibold text-inherit focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ui-focus"
      >
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24">
          <path
            d="M3 6h18M3 12h18M3 18h18"
            stroke="currentColor"
            strokeWidth="2"
          />
        </svg>
        <span className="hidden min-[24rem]:inline">Menu</span>
      </DialogTrigger>
      <DialogContent
        overlayClassName="!bg-black/40"
        style={
          anchor
            ? {
                left: `clamp(0px, calc(${anchor.right}px - 18rem), 100% - 18rem)`,
                top:
                  anchor.bottom <= window.innerHeight / 2
                    ? Math.max(0, anchor.bottom)
                    : 'auto',
                bottom:
                  anchor.bottom <= window.innerHeight / 2
                    ? 'auto'
                    : Math.max(0, window.innerHeight - anchor.top),
                maxHeight: '50dvh',
              }
            : undefined
        }
        className="max-sm:!top-auto !m-0 max-sm:!w-full sm:!w-72 max-sm:!rounded-b-none border-solid px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] [body:has(.recitation-book)_&]:!bg-book-paper [body:has(.recitation-book)_&]:!font-book-slab [body:has(.recitation-book)_&]:!text-book-ink [body:has(.vocabulary-type)_&]:!font-[Geist,system-ui,sans-serif] [body:has(.vocabulary-type)_&]:!bg-ui-background"
      >
        <div className="flex items-center justify-between gap-2">
          <DialogTitle className="m-0 text-lg">Menu</DialogTitle>
          <DialogClose className="min-h-11 min-w-11 cursor-pointer border-0 bg-transparent font-[family-name:inherit] text-base font-semibold text-inherit">
            Close
          </DialogClose>
        </div>
        <nav
          aria-label="Page links"
          className="grid gap-2 [&>div]:contents [&>div]:font-[family-name:inherit] [&>div]:text-inherit [&_a]:box-border [&_a]:w-full [&_a]:rounded-none [&_a]:border-0 [&_a]:border-t [&_a]:border-solid [&_a]:border-ui-border [&_a]:bg-transparent [&_a]:px-2 [&_a]:text-base [&_a]:font-semibold [&_a]:text-inherit [&_a]:no-underline [&_a:hover]:underline"
        >
          {children}
        </nav>
      </DialogContent>
    </DialogRoot>
  )
}

export function PrototypeToolbarSlot({
  location = new URL(window.location.href),
}: {
  readonly location?: URL
}) {
  const session = usePrototypeSession()

  return (
    <AccountToolbar homeHref={import.meta.env.BASE_URL}>
      {session?.status === 'authenticated' && (
        <ProfileLink
          href={getProfileHref(location)}
          identityLabel={session.identity.label}
        />
      )}
      {session?.status === 'guest' && (
        <AccountLink href={getSignInHref(location)}>Sign in</AccountLink>
      )}
    </AccountToolbar>
  )
}
