import { describe, expect, it } from 'vitest'
import { en } from './en'
import { fa } from './fa'
import { interpolate } from './index'

function placeholders(template: string): string[] {
  return [...template.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!).sort()
}

describe('i18n dictionaries', () => {
  it('have identical keys', () => {
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort())
  })

  it('have non-empty strings and matching placeholders for every key', () => {
    for (const key of Object.keys(en) as Array<keyof typeof en>) {
      expect(en[key].trim().length, `en.${key}`).toBeGreaterThan(0)
      expect(fa[key].trim().length, `fa.${key}`).toBeGreaterThan(0)
      expect(placeholders(fa[key]), `placeholders for ${key}`).toEqual(placeholders(en[key]))
    }
  })

  it('keeps revised helper copy accurate and free of developer shorthand', () => {
    expect(en['serverUrl.helper']).toContain('https://')
    expect(en['serverUrl.helper']).toContain('localhost')
    expect(fa['serverUrl.helper']).toContain('https://')
    expect(fa['serverUrl.helper']).toContain('localhost')
    expect(en['transfer.amountHelper']).toContain('Whole numbers only')
    expect(en['transfer.amountHelper']).toContain('1 T = 1,000 toman')
    expect(fa['transfer.amountHelper']).toContain('T')
    expect(fa['transfer.amountHelper']).toContain('تومان')
    expect(en['request.you']).toBe('{name} (you)')
    expect(en['transfer.youOption']).toBe('{name} (you)')
    expect(fa['request.you']).toBe('{name} (تو)')
    expect(fa['transfer.youOption']).toBe('{name} (تو)')
    expect(en['people.subtitle']).toBe('{count} others · relative to you')
    expect(en['people.subtitleOne']).toBe('{count} other · relative to you')
    expect(fa['people.subtitle']).toContain('{count}')
    expect(en['settings.glassDescription']).toBe(
      'Translucent panels over a soft backdrop. Turn off for flat, opaque surfaces.',
    )
    expect(en['settings.nameHelper'].endsWith('.')).toBe(true)
    expect(fa['settings.nameHelper'].endsWith('.')).toBe(true)
    expect(en['newProfile.pinHelper'].endsWith('.')).toBe(true)
    expect(fa['newProfile.pinHelper'].endsWith('.')).toBe(true)
    for (const key of [
      'photoCard.photoHelper',
      'photoCard.cardHelper',
      'settings.photoHelper',
      'settings.cardHelper',
      'history.subtitle',
      'settings.editProfile',
    ] as const) {
      expect(en[key]).not.toContain('·')
      expect(fa[key]).not.toContain('·')
    }
  })

  it('uses the approved one-word relation tags and neutral removed label', () => {
    expect(en['relation.owes']).toBe('Owes')
    expect(en['relation.owed']).toBe('Owed')
    expect(en['relation.settled']).toBe('Settled')
    expect(fa['relation.owes']).toBe('بدهی')
    expect(fa['relation.owed']).toBe('طلب')
    expect(fa['relation.settled']).toBe('تسویه')
    expect(en['member.removed']).toBe('Removed member')
    expect(fa['member.removed']).toBe('عضو حذف‌شده')
  })
})

describe('interpolate', () => {
  it('replaces named placeholders and leaves unknown ones intact', () => {
    expect(
      interpolate('{name} requests {amount} from you', { name: 'Nima', amount: '100 T' }),
    ).toBe('Nima requests 100 T from you')
    expect(interpolate('Hello {missing}', { name: 'Sara' })).toBe('Hello {missing}')
  })
})
