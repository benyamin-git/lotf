import { useId, type ReactNode } from 'react'

export interface ToggleFieldProps {
  label: string
  hint?: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  className?: string
}

export function ToggleField({
  label,
  hint,
  checked,
  onChange,
  disabled,
  className,
}: ToggleFieldProps) {
  const id = useId()
  const labelId = `${id}-label`
  const hintId = `${id}-hint`

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelId}
      aria-describedby={hint ? hintId : undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={className ? `toggle-field ${className}` : 'toggle-field'}
    >
      <span className="toggle-text">
        <span id={labelId} className="toggle-label">
          {label}
        </span>
        {hint ? (
          <span id={hintId} className="toggle-hint">
            {hint}
          </span>
        ) : null}
      </span>
      <span aria-hidden="true" className="toggle-track">
        <span className="toggle-thumb" />
      </span>
    </button>
  )
}
