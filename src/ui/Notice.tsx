import type { ReactNode } from 'react'

export function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="notice">
      <span className="dot" aria-hidden="true" />
      <p>{children}</p>
    </div>
  )
}
