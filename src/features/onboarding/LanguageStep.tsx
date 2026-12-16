import { useState } from 'react'
import { Check } from 'lucide-react'
import { en } from '../../i18n/en'
import { useI18n } from '../../i18n'
import { Button } from '../../ui/Button'

interface LanguageStepProps {
  onNext: () => void
}

export function LanguageStep({ onNext }: LanguageStepProps) {
  const { lang, setLang } = useI18n()
  const [selected, setSelected] = useState<'en' | 'fa'>(lang)

  function card(code: 'en' | 'fa', label: string, persian = false) {
    const isSelected = selected === code
    return (
      <button
        type="button"
        className={`select-card${isSelected ? ' selected' : ''}`}
        aria-pressed={isSelected}
        onClick={() => setSelected(code)}
      >
        <span
          className={`card-title${persian ? ' lang-fa' : ''}`}
          lang={persian ? 'fa' : undefined}
          dir={persian ? 'rtl' : undefined}
        >
          {label}
        </span>
        {isSelected ? <Check className="icon check" aria-hidden="true" /> : null}
      </button>
    )
  }

  return (
    <>
      <div className="wizard-body" lang="en" dir="ltr">
        <div>
          <h1 className="t-display">{en['language.title']}</h1>
          <p className="t-prose muted">{en['language.subtitle']}</p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {card('en', en['language.english'])}
          {card('fa', en['language.farsi'], true)}
        </div>
      </div>
      <div className="wizard-foot">
        <Button
          block
          onClick={() => {
            setLang(selected)
            onNext()
          }}
        >
          {en['language.continue']}
        </Button>
      </div>
    </>
  )
}
