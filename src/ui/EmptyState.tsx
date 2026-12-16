import type { ReactNode } from 'react'

export interface EmptyStateProps {
  title: string
  body?: string
  children?: ReactNode
}

export function EmptyState({ title, body, children }: EmptyStateProps) {
  return (
    <div className="glass-sub empty">
      <span className="t-title">{title}</span>
      {body ? <span className="t-micro muted">{body}</span> : null}
      {children}
    </div>
  )
}
