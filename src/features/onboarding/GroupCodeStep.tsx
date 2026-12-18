import { useState } from 'react'
import { ApiError, unlockServer } from '../../api/client'
import { useSession } from '../../app/SessionProvider'
import { useI18n } from '../../i18n'
import type { TranslationKey } from '../../i18n'
import { apiErrorKey } from '../../lib/errors'
import { Button } from '../../ui/Button'
import { Field } from '../../ui/Field'

interface GroupCodeStepProps {
  onNext: () => void
}

export function GroupCodeStep({ onNext }: GroupCodeStepProps) {
  const { t } = useI18n()
  const { serverUrl, establishDevice } = useSession()
  const [code, setCode] = useState('')
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function submit() {
    if (!serverUrl || submitting) return
    setSubmitting(true)
    setErrorKey(null)
    try {
      const result = await unlockServer(serverUrl, code.trim())
      establishDevice(serverUrl, result.deviceToken)
      onNext()
    } catch (error) {
      if (error instanceof ApiError && error.code === 'INVALID_CODE') {
        setErrorKey('groupCode.error')
      } else {
        setErrorKey(apiErrorKey(error))
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <div className="wizard-body">
        <div>
          <h1 className="t-display">{t('groupCode.title')}</h1>
          <p className="t-prose muted">{t('groupCode.subtitle')}</p>
        </div>
        <Field
          htmlFor="wizard-group-code"
          label={t('groupCode.label')}
          error={errorKey ? t(errorKey) : null}
        >
          {({ describedBy, invalid }) => (
            <input
              id="wizard-group-code"
              className={`input glass-field${invalid ? ' invalid' : ''}`}
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={code}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => {
                setCode(event.target.value)
                if (errorKey) setErrorKey(null)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  void submit()
                }
              }}
            />
          )}
        </Field>
      </div>
      <div className="wizard-foot">
        <Button
          block
          disabled={submitting || code.trim().length === 0}
          onClick={() => void submit()}
        >
          {t('wizard.continue')}
        </Button>
      </div>
    </>
  )
}
