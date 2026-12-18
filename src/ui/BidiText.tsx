import { Fragment } from 'react'
import type { ReactNode } from 'react'
import { useI18n } from '../i18n'
import type { TranslationKey } from '../i18n'

export interface BidiTextProps {
  k: TranslationKey
  vars?: Record<string, ReactNode>
  ltr?: string[]
}

// Interpolates dictionary templates into isolated runs so Latin names, amounts
// and notes do not reorder inside RTL (or LTR) sentences.
export function BidiText({ k, vars = {}, ltr = [] }: BidiTextProps) {
  const { t } = useI18n()
  const template = t(k)
  const parts = template.split(/(\{\w+\})/)
  return (
    <>
      {parts.map((part, index) => {
        const match = /^\{(\w+)\}$/.exec(part)
        const name = match?.[1]
        if (!name || !(name in vars)) return <Fragment key={index}>{part}</Fragment>
        const value = vars[name]
        if (typeof value === 'string' || typeof value === 'number') {
          return (
            <bdi key={index} dir={ltr.includes(name) ? 'ltr' : undefined}>
              {value}
            </bdi>
          )
        }
        return <Fragment key={index}>{value}</Fragment>
      })}
    </>
  )
}
