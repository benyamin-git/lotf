import { useId, type ReactNode } from 'react'

export interface FieldControlProps {
  describedBy?: string
  invalid: boolean
}

export interface FieldProps {
  label?: ReactNode
  htmlFor?: string
  helper?: ReactNode
  error?: ReactNode
  counter?: ReactNode
  className?: string
  children: ReactNode | ((control: FieldControlProps) => ReactNode)
}

export function Field({ label, htmlFor, helper, error, counter, className, children }: FieldProps) {
  const id = useId()
  const errorId = `${id}-error`
  const helperId = `${id}-helper`
  const describedBy = error ? errorId : helper ? helperId : undefined
  const invalid = Boolean(error)
  const content = typeof children === 'function' ? children({ describedBy, invalid }) : children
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
          {counter ? (
            <span className="t-micro muted num">
              <bdi dir="ltr">{counter}</bdi>
            </span>
          ) : null}
        </div>
      ) : null}
      {content}
      {error ? (
        <span id={errorId} className="field-error" role="alert">
          {error}
        </span>
      ) : helper ? (
        <span id={helperId} className="helper">
          {helper}
        </span>
      ) : null}
    </div>
  )
}
