import { Icon, type IconName } from '@scratch-pages/ui'
import { studyControlClassName } from './study-styles'
import type { ComponentProps } from 'react'

type StudyButtonProps = ComponentProps<'button'> & {
  readonly icon?: IconName | undefined
  readonly variant?: 'primary' | 'outline' | 'ghost'
}

export function StudyButton({
  icon,
  children,
  variant = 'primary',
  className = '',
  type = 'button',
  ...props
}: StudyButtonProps) {
  return (
    <button
      className={`${studyControlClassName} inline-flex items-center justify-center gap-2 font-[650] cursor-pointer data-[treatment=primary]:bg-study-accent data-[treatment=primary]:text-study-inverse data-[treatment=primary]:border-study-accent data-[treatment=ghost]:bg-transparent data-[treatment=ghost]:border-transparent data-[treatment=primary]:enabled:hover:bg-study-accent-hover [&:not([data-treatment=primary]):enabled:hover]:bg-study-canvas [&:not([data-treatment=primary]):enabled:hover]:border-study-rule aria-pressed:bg-study-accent! aria-pressed:text-study-inverse disabled:opacity-55 disabled:cursor-default ${className}`}
      data-treatment={variant}
      type={type}
      {...props}
    >
      {icon && <Icon name={icon} />}
      {children}
    </button>
  )
}
