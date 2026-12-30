import { Icon } from '@scratch-pages/ui'
import { useId, type ComponentPropsWithoutRef } from 'react'

type BookSelectProps = Omit<
  ComponentPropsWithoutRef<'select'>,
  'id' | 'className' | 'multiple' | 'size'
> & {
  readonly label?: string
  readonly labelClassName?: string
}

export function BookSelect({
  label,
  labelClassName,
  ...props
}: BookSelectProps) {
  const id = useId()
  const control = (
    <span className="relative inline-grid min-w-0 max-w-full">
      <select
        id={id}
        {...props}
        className="h-11 min-w-0 cursor-pointer appearance-none truncate rounded-none border-0 border-b border-solid border-book-rule bg-book-paper ps-1 pe-8 font-book-slab text-base font-semibold text-book-ink hover:border-book-mark focus-visible:border-book-mark disabled:cursor-default disabled:opacity-60 forced-colors:appearance-auto"
      />

      <span className="pointer-events-none absolute end-1 top-1/2 flex -translate-y-1/2 rotate-90 text-book-mark forced-colors:hidden">
        <Icon name="next" />
      </span>
    </span>
  )
  return label ? (
    <label htmlFor={id} className={labelClassName}>
      {label}

      {control}
    </label>
  ) : (
    control
  )
}
