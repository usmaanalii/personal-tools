import type { ComponentPropsWithRef } from 'react'
import { Icon, type IconName } from './icon'

type ButtonProps = ComponentPropsWithRef<'button'> & {
  readonly icon?: IconName | undefined
  variant?: 'primary' | 'outline' | 'ghost' | 'soft'
  size?: 'default' | 'icon' | 'compact'
}

const variants = {
  primary:
    'border-x-0 border-y-4 border-solid border-transparent bg-ui-primary bg-clip-padding font-semibold text-ui-on-primary hover:enabled:bg-ui-primary-hover',
  soft: 'border-x-0 border-y-4 border-solid border-transparent bg-ui-primary/10 bg-clip-padding font-semibold text-ui-primary hover:enabled:bg-ui-primary/15',
  outline:
    'border border-solid border-ui-border bg-transparent font-medium text-ui-foreground hover:enabled:bg-ui-primary/5',
  ghost:
    'border-0 bg-transparent font-medium text-ui-muted hover:enabled:bg-ui-primary/5 aria-pressed:font-semibold aria-pressed:text-ui-primary aria-pressed:underline aria-pressed:decoration-2 aria-pressed:underline-offset-[7px]',
  icon: 'border-0 bg-transparent text-ui-muted hover:enabled:bg-ui-background aria-pressed:bg-ui-primary aria-pressed:text-ui-on-primary aria-pressed:hover:enabled:bg-ui-primary-hover',
}

const sizes = {
  default: 'px-3 py-1.5 text-sm',
  icon: 'size-11 shrink-0 p-0 text-base font-bold',
  compact: 'px-2 py-1.5 text-sm',
}

export function Button({
  icon,
  children,
  className = '',
  type = 'button',
  variant = 'primary',
  size = 'default',
  ...props
}: ButtonProps) {
  const appearance = variant === 'ghost' && size === 'icon' ? 'icon' : variant

  return (
    <button
      className={`ui-button box-border inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-ui-control font-ui-body leading-normal cursor-pointer transition-colors duration-(--theme-motion-fast) focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-ui-focus disabled:cursor-default disabled:opacity-60 ${variants[appearance]} ${sizes[size]} ${className}`}
      type={type}
      {...props}
    >
      {icon && <Icon name={icon} />}

      {children}
    </button>
  )
}

type IconButtonProps = Omit<
  ButtonProps,
  'children' | 'size' | 'variant' | 'aria-label' | 'title'
> & {
  readonly icon: IconName
  readonly label: string
}

export function IconButton({ icon, label, ...props }: IconButtonProps) {
  return (
    <Button
      {...props}
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
    >
      <Icon
        name={icon}
        filled={
          props['aria-pressed'] === true || props['aria-pressed'] === 'true'
        }
      />
    </Button>
  )
}
