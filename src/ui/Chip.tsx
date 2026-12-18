import type { ReactNode } from 'react'

export type ChipTone = 'neutral' | 'profit' | 'loss' | 'warning' | 'primary'

export interface ChipProps {
  tone?: ChipTone
  dot?: boolean
  className?: string
  children: ReactNode
}

export function Chip({ tone = 'neutral', dot = true, className, children }: ChipProps) {
  const classes = [
    'chip',
    tone === 'primary' ? '' : 'glass-tint',
    tone === 'neutral' ? '' : `chip-${tone}`,
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <span className={classes}>
      {dot ? <span className="dot" aria-hidden="true" /> : null}
      {children}
    </span>
  )
}
