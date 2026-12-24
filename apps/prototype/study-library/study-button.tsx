import type { ComponentProps } from 'react'

type StudyButtonProps = ComponentProps<'button'> & {
  readonly variant?: 'primary' | 'outline' | 'ghost'
}

export function StudyButton({
  variant = 'primary',
  className = '',
  type = 'button',
  ...props
}: StudyButtonProps) {
  return (
    <button
      className={`study-button ${className}`}
      data-treatment={variant}
      type={type}
      {...props}
    />
  )
}
