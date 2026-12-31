import type { ReaderAuth } from './reader-account'
import { validPage } from '../features/mushaf/mushaf-pages'
import {
  createPrivateLibrary,
  type PrivateLibrary,
} from '../features/qul/private-library'
import type { Session } from '@scratch-pages/auth'
import {
  AccountLink,
  Icon,
  IconButton,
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
  type ComponentProps,
  type ReactNode,
  type RefObject,
  useContext,
  useMemo,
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

const AccountToken =
  createContext<ReaderAuth['getAccountAccessToken']>(undefined)

export function useAccountToken() {
  return useContext(AccountToken)
}

const LibraryFiles = createContext<PrivateLibrary | undefined>(undefined)

export function useLibraryFiles() {
  return useContext(LibraryFiles)
}

export function PrototypeLayout({
  getAccessToken,
  session,
  children,
}: {
  readonly session: Session | undefined
  readonly children: ReactNode
  readonly getAccessToken?: ReaderAuth['getAccountAccessToken']
}) {
  const id =
    session?.status === 'authenticated' ? session.identity.id : undefined
  const files = useMemo(
    () =>
      id && getAccessToken
        ? createPrivateLibrary(id, getAccessToken)
        : undefined,
    [id, getAccessToken],
  )

  return (
    <AccountSession value={session}>
      <AccountToken value={getAccessToken}>
        <LibraryFiles value={files}>{children}</LibraryFiles>
      </AccountToken>
    </AccountSession>
  )
}

export function PrototypeTitleRow({
  children,
  links,
  ...menu
}: {
  readonly children: ReactNode
  readonly links?: ReactNode
} & Pick<
  ComponentProps<typeof PrototypePageMenu>,
  'triggerRef' | 'showLibrary'
>) {
  return (
    <div className="flex items-center justify-between gap-2 wrap-anywhere">
      {children}

      <PrototypePageMenu {...menu}>{links}</PrototypePageMenu>
    </div>
  )
}

function getMenuPosition(anchor: DOMRect | undefined) {
  if (!anchor) return undefined

  const below = anchor.bottom <= window.innerHeight / 2
  const offset = Math.max(
    0,
    below ? anchor.bottom : window.innerHeight - anchor.top,
  )

  return {
    left: `clamp(0px, calc(${anchor.right}px - 18rem), 100% - 18rem)`,
    top: below ? offset : 'auto',
    bottom: below ? 'auto' : offset,
    maxHeight: `calc(100dvh - ${offset}px - 0.5rem)`,
  }
}

function LibraryLink() {
  const files = useLibraryFiles()
  const path = `${import.meta.env.BASE_URL}qul-resource-browser/`

  if (!files || window.location.pathname.startsWith(path)) return null

  const page = Number(new URL(window.location.href).searchParams.get('page'))
  const href = validPage(page) ? `${path}?page=${page}` : path

  return <AccountLink href={href}>QUL Explorer</AccountLink>
}

export function PrototypePageMenu({
  children = <PrototypeToolbarSlot />,
  title = 'Menu',
  triggerRef,
  showLibrary = true,
  onCloseAutoFocus,
}: {
  readonly children?: ReactNode
  readonly title?: string
  readonly triggerRef?: RefObject<HTMLButtonElement | null>
  readonly showLibrary?: boolean
  readonly onCloseAutoFocus?: ComponentProps<
    typeof DialogContent
  >['onCloseAutoFocus']
}) {
  const localTrigger = useRef<HTMLButtonElement>(null)
  const trigger = triggerRef ?? localTrigger
  const [open, setOpen] = useState(false)
  const [anchor, setAnchor] = useState<DOMRect>()

  const updateAnchor = useCallback(() => {
    setAnchor(
      window.matchMedia?.('(min-width: 40rem)').matches
        ? trigger.current?.getBoundingClientRect()
        : undefined,
    )
  }, [trigger])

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
        <Icon name="menu" />

        <span className="hidden min-[24rem]:inline">Menu</span>
      </DialogTrigger>

      <DialogContent
        overlayClassName="!bg-black/40"
        onCloseAutoFocus={onCloseAutoFocus}
        style={getMenuPosition(anchor)}
        className="max-sm:!top-auto !m-0 max-sm:!w-full sm:!w-72 max-sm:!rounded-b-none border-solid px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] [body:has(.recitation-book)_&]:!bg-book-paper [body:has(.recitation-book)_&]:!font-book-slab [body:has(.recitation-book)_&]:!text-book-ink [body:has(.vocabulary-type)_&]:!font-[Geist,system-ui,sans-serif] [body:has(.vocabulary-type)_&]:!bg-ui-background"
      >
        <div className="flex items-center justify-between gap-2">
          <DialogTitle className="m-0 text-lg">{title}</DialogTitle>

          <DialogClose asChild>
            <IconButton icon="close" label="Close" className="text-inherit" />
          </DialogClose>
        </div>

        <nav
          aria-label="Page links"
          className="grid gap-2 [&>div]:contents [&>div]:font-[family-name:inherit] [&>div]:text-inherit [&_a]:box-border [&_a]:w-full [&_a]:rounded-none [&_a]:border-0 [&_a]:border-t [&_a]:border-solid [&_a]:border-ui-border [&_a]:bg-transparent [&_a]:px-2 [&_a]:text-base [&_a]:font-semibold [&_a]:text-inherit [&_a]:no-underline [&_a:hover]:underline"
        >
          {children}

          {showLibrary && <LibraryLink />}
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
