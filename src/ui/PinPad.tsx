import { Delete } from 'lucide-react'
import { useI18n } from '../i18n'
import { toLocaleDigits } from '../lib/format'

export interface PinPadProps {
  value: string
  onChange: (next: string) => void
  maxLength?: number
  error?: string | null
  disabled?: boolean
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const

export function PinPad({ value, onChange, maxLength = 6, error, disabled = false }: PinPadProps) {
  const { t, lang } = useI18n()

  function press(digit: string) {
    if (disabled || value.length >= maxLength) return
    onChange(value + digit)
  }

  function backspace() {
    if (disabled || value.length === 0) return
    onChange(value.slice(0, -1))
  }

  return (
    <div className="pin-wrap">
      <div
        className="pin-dots"
        role="img"
        aria-label={t('pin.dotsLabel', { count: toLocaleDigits(value.length, lang) })}
      >
        {Array.from(value).map((_, index) => (
          <span key={index} className="pin-dot" />
        ))}
      </div>
      {error ? (
        <span className="field-error" role="alert">
          {error}
        </span>
      ) : null}
      <div className="keypad" role="group" aria-label={t('pin.keypadLabel')}>
        {DIGITS.map((digit) => (
          <button
            key={digit}
            type="button"
            className="keypad-key glass-tile state-layer num"
            disabled={disabled}
            onClick={() => press(digit)}
          >
            {toLocaleDigits(digit, lang)}
          </button>
        ))}
        <button
          type="button"
          className="keypad-key blank"
          tabIndex={-1}
          aria-hidden="true"
          disabled={disabled}
        />
        <button
          type="button"
          className="keypad-key glass-tile state-layer num"
          disabled={disabled}
          onClick={() => press('0')}
        >
          {toLocaleDigits('0', lang)}
        </button>
        <button
          type="button"
          className="keypad-key glass-tile state-layer"
          aria-label={t('pin.backspace')}
          disabled={disabled}
          onClick={backspace}
        >
          <Delete className="icon" aria-hidden="true" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  )
}
