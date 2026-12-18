import { useState } from 'react'
import { normalizeServerUrl } from '../../api/client'
import { useI18n } from '../../i18n'
import { useSession } from '../../app/SessionProvider'
import { Button } from '../../ui/Button'
import { Field } from '../../ui/Field'

interface ServerUrlStepProps {
  onNext: () => void
}

export function ServerUrlStep({ onNext }: ServerUrlStepProps) {
  const { t } = useI18n()
  const { serverUrl, setServerUrl } = useSession()
  const [value, setValue] = useState(serverUrl ?? '')
  const [error, setError] = useState<string | null>(null)

  function submit() {
    const normalized = normalizeServerUrl(value)
    if (!normalized) {
      setError(t('serverUrl.invalid'))
      return
    }
    setError(null)
    setServerUrl(normalized)
    onNext()
  }

  return (
    <>
      <div className="wizard-body">
        <div>
          <h1 className="t-display">{t('serverUrl.title')}</h1>
          <p className="t-prose muted">{t('serverUrl.subtitle')}</p>
        </div>
        <Field
          htmlFor="wizard-server-url"
          label={t('serverUrl.label')}
          helper={t('serverUrl.helper')}
          error={error}
        >
          {({ describedBy, invalid }) => (
            <input
              id="wizard-server-url"
              className={`input glass-field num${invalid ? ' invalid' : ''}`}
              type="url"
              dir="ltr"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              value={value}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => {
                setValue(event.target.value)
                if (error) setError(null)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  submit()
                }
              }}
            />
          )}
        </Field>
      </div>
      <div className="wizard-foot">
        <Button block onClick={submit}>
          {t('wizard.continue')}
        </Button>
      </div>
    </>
  )
}
