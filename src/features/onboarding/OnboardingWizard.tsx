import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useI18n } from '../../i18n'
import { toLocaleDigits } from '../../lib/format'
import { Backdrop } from '../../ui/Backdrop'
import { BrandMark } from '../../ui/BrandMark'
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

const STEP_NUMBER: Record<Step, number> = {
  language: 1,
  server: 2,
  code: 3,
  profile: 4,
  pin: 5,
  newProfile: 5,
  photo: 6,
}

const PROFILE_GATE_STEP: Partial<Record<Step, number>> = {
  profile: 1,
  pin: 2,
  newProfile: 2,
  photo: 3,
}

export function OnboardingWizard({ start }: OnboardingWizardProps) {
  const { t, lang } = useI18n()
  const [step, setStep] = useState<Step>(start)
  const [picked, setPicked] = useState<WizardProfile | null>(null)

  const canGoBack = step !== 'language' && step !== 'photo'
  const isProfileGate = start === 'profile'
  const totalSteps = isProfileGate ? 3 : 6
  const currentStep = isProfileGate ? (PROFILE_GATE_STEP[step] ?? 1) : STEP_NUMBER[step]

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
      <Backdrop />
      <div className="wizard">
        <div className="wizard-top">
          <div className="wizard-top-left">
            {canGoBack ? (
              <button
                type="button"
                className="icon-btn"
                aria-label={t('nav.back')}
                onClick={goBack}
              >
                <ArrowLeft className="icon flip-rtl" aria-hidden="true" strokeWidth={1.75} />
              </button>
            ) : null}
            <div className="brand">
              <BrandMark />
              <span>{t('app.name')}</span>
            </div>
          </div>
          <span className="t-micro muted wizard-step">
            {t('wizard.step', {
              current: toLocaleDigits(currentStep, lang),
              total: toLocaleDigits(totalSteps, lang),
            })}
          </span>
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
