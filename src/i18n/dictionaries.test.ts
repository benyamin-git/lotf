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
