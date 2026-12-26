import type { ComponentPropsWithRef } from 'react'

/** Native input; the caller supplies its visible label and any description. */
export function Input({
  className = '',
  ...props
}: ComponentPropsWithRef<'input'>) {
  return <input className={`ui-field w-full ${className}`} {...props} />
}
