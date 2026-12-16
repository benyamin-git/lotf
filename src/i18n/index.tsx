/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Language } from '../../shared/types'
import { formatDateTime, formatFeedTime, formatT } from '../lib/format'
import type { FormatTOptions } from '../lib/format'
import { readFontMode, readLanguage, saveLanguage } from '../preferences'
import { applyDocumentPreferences } from '../theme/appInit'
import { en } from './en'
import type { TranslationKey } from './en'
import { fa } from './fa'

export function interpolate(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  )
}

const DICTIONARIES: Record<Language, Record<TranslationKey, string>> = { en, fa }

export interface I18nContextValue {
  lang: Language
  dir: 'ltr' | 'rtl'
  setLang: (lang: Language) => void
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string
  formatT: (amount: number, opts?: FormatTOptions) => string
  formatDateTime: (iso: string, timeZone?: string) => string
  formatFeedTime: (iso: string, now?: Date, timeZone?: string) => string
}

const I18nContext = createContext<I18nContextValue | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => readLanguage())

  useEffect(() => {
    applyDocumentPreferences(lang, readFontMode())
  }, [lang])

  const setLang = useCallback((next: Language) => {
    saveLanguage(next)
    applyDocumentPreferences(next, readFontMode())
    setLangState(next)
  }, [])

  const value = useMemo<I18nContextValue>(() => {
    const dict = DICTIONARIES[lang]
    return {
      lang,
      dir: lang === 'fa' ? 'rtl' : 'ltr',
      setLang,
      t: (key, vars) => interpolate(dict[key] ?? en[key] ?? key, vars),
      formatT: (amount, opts) => formatT(amount, lang, opts),
      formatDateTime: (iso, timeZone) => formatDateTime(iso, lang, timeZone),
      formatFeedTime: (iso, now, timeZone) => formatFeedTime(iso, lang, now, timeZone),
    }
  }, [lang, setLang])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext)
  if (!context) throw new Error('useI18n must be used inside I18nProvider')
  return context
}

export type { TranslationKey }
