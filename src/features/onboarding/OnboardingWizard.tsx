import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useI18n } from '../../i18n'
import { GroupCodeStep } from './GroupCodeStep'
import { LanguageStep } from './LanguageStep'
import { NewProfileStep } from './NewProfileStep'
import { PhotoCardStep } from './PhotoCardStep'
import { PinStep } from './PinStep'
import { ProfilePickerStep } from './ProfilePickerStep'
import { ServerUrlStep } from './ServerUrlStep'
import type { WizardProfile } from './types'

type Step = 'language' | 'server' | 'code' | 'profile' | 'pin' | 'newProfile' | 'photo'

export interface OnboardingWizardProps {
  start: 'language' | 'server' | 'profile'
}

export function OnboardingWizard({ start }: OnboardingWizardProps) {
  const { t } = useI18n()
  const [step, setStep] = useState<Step>(start)
  const [picked, setPicked] = useState<WizardProfile | null>(null)

  const canGoBack = step !== 'language' && step !== 'photo'

  function goBack() {
    switch (step) {
      case 'server':
        setStep('language')
        break
      case 'code':
        setStep('server')
        break
      case 'profile':
        setStep('code')
        break
      case 'pin':
      case 'newProfile':
        setPicked(null)
        setStep('profile')
        break
      default:
        break
    }
  }

  return (
    <div className="app-shell">
      <div className="glass-backdrop" aria-hidden="true">
        <div className="glass-backdrop-pool" />
        <div className="glass-backdrop-vignette" />
        <div className="glass-backdrop-noise" />
      </div>
      <div className="wizard">
        <div className="wizard-top">
          {canGoBack ? (
            <button type="button" className="icon-btn" aria-label={t('nav.back')} onClick={goBack}>
              <ArrowLeft className="icon flip-rtl" aria-hidden="true" strokeWidth={1.75} />
            </button>
          ) : null}
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              {t('brand.mark')}
            </span>
            <span>{t('app.name')}</span>
          </div>
        </div>
        {step === 'language' ? <LanguageStep onNext={() => setStep('server')} /> : null}
        {step === 'server' ? <ServerUrlStep onNext={() => setStep('code')} /> : null}
        {step === 'code' ? <GroupCodeStep onNext={() => setStep('profile')} /> : null}
        {step === 'profile' ? (
          <ProfilePickerStep
            onPick={(profile) => {
              setPicked(profile)
              setStep('pin')
            }}
            onNew={() => setStep('newProfile')}
          />
        ) : null}
        {step === 'pin' && picked ? <PinStep profile={picked} /> : null}
        {step === 'newProfile' ? <NewProfileStep onCreated={() => setStep('photo')} /> : null}
        {step === 'photo' ? <PhotoCardStep /> : null}
      </div>
    </div>
  )
}
