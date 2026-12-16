import type { ReactNode } from 'react'

export interface FieldProps {
  label?: ReactNode
  htmlFor?: string
  helper?: ReactNode
  error?: ReactNode
  counter?: ReactNode
  className?: string
  children: ReactNode
}

export function Field({ label, htmlFor, helper, error, counter, className, children }: FieldProps) {
  const classes = ['field', className ?? ''].filter(Boolean).join(' ')
  return (
    <div className={classes}>
      {label || counter ? (
        <div className={counter ? 'field-head' : undefined}>
          {label ? (
            htmlFor ? (
              <label htmlFor={htmlFor}>{label}</label>
            ) : (
              <span className="field-label">{label}</span>
            )
          ) : null}
          {counter ? <span className="t-micro muted num">{counter}</span> : null}
        </div>
      ) : null}
      {children}
      {error ? (
        <span className="field-error" role="alert">
          {error}
        </span>
      ) : helper ? (
        <span className="helper">{helper}</span>
      ) : null}
    </div>
  )
}
