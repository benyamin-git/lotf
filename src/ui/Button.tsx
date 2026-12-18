import type { ButtonHTMLAttributes } from 'react'

export type ButtonVariant = 'primary' | 'tonal' | 'text' | 'text-loss'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  block?: boolean
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: 'btn-primary',
  tonal: 'btn-tonal glass-tint',
  text: 'btn-text',
  'text-loss': 'btn-text btn-loss',
}

export function Button({
  variant = 'primary',
  block = false,
  className,
  type = 'button',
  ...rest
}: ButtonProps) {
  const classes = [
    'btn',
    'state-layer',
    VARIANT_CLASS[variant],
    block ? 'btn-block' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ')
  return <button type={type} className={classes} {...rest} />
}
