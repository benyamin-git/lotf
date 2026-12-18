import { beforeEach, describe, expect, it } from 'vitest'
import { APP_INIT_SCRIPT, applyDocumentPreferences, injectAppInit } from './appInit'

function resetDocument() {
  const html = document.documentElement
  html.lang = ''
  html.dir = ''
  html.removeAttribute('data-font')
  html.removeAttribute('data-glass')
}

beforeEach(() => {
  localStorage.clear()
  resetDocument()
})

describe('applyDocumentPreferences', () => {
  it('sets English LTR, App font and glass on by default', () => {
    applyDocumentPreferences('en', 'app')
    expect(document.documentElement.lang).toBe('en')
    expect(document.documentElement.dir).toBe('ltr')
    expect(document.documentElement.dataset.font).toBe('app')
    expect(document.documentElement.dataset.glass).toBe('on')
  })

  it('sets Persian RTL, System font and glass off', () => {
    applyDocumentPreferences('fa', 'system', 'off')
    expect(document.documentElement.lang).toBe('fa')
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.dataset.font).toBe('system')
    expect(document.documentElement.dataset.glass).toBe('off')
  })

  it('keeps an existing off choice when applying language or font', () => {
    document.documentElement.dataset.glass = 'off'
    applyDocumentPreferences('en', 'app')
    expect(document.documentElement.dataset.glass).toBe('off')
  })
})

describe('APP_INIT_SCRIPT', () => {
  it('applies defaults before paint with an empty storage', () => {
    new Function(APP_INIT_SCRIPT)()
    expect(document.documentElement.lang).toBe('en')
    expect(document.documentElement.dir).toBe('ltr')
    expect(document.documentElement.dataset.font).toBe('app')
    expect(document.documentElement.dataset.glass).toBe('on')
  })

  it('reads stored language, font and glass preferences', () => {
    localStorage.setItem('lotf.language', 'fa')
    localStorage.setItem('lotf.font', 'system')
    localStorage.setItem('lotf.glass', 'off')
    new Function(APP_INIT_SCRIPT)()
    expect(document.documentElement.lang).toBe('fa')
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.dataset.font).toBe('system')
    expect(document.documentElement.dataset.glass).toBe('off')
  })

  it('ignores invalid stored values', () => {
    localStorage.setItem('lotf.language', 'de')
    localStorage.setItem('lotf.font', 'mono')
    localStorage.setItem('lotf.glass', 'frosted')
    new Function(APP_INIT_SCRIPT)()
    expect(document.documentElement.lang).toBe('en')
    expect(document.documentElement.dir).toBe('ltr')
    expect(document.documentElement.dataset.font).toBe('app')
    expect(document.documentElement.dataset.glass).toBe('on')
  })
})

describe('injectAppInit', () => {
  it('injects the script into head before the module entry script', () => {
    const html =
      '<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>Lotf</title></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>'
    const injected = injectAppInit(html)
    expect(injected).toContain('<script>')
    expect(injected).toContain('lotf.language')
    expect(injected).toContain('lotf.glass')
    const scriptIndex = injected.indexOf(APP_INIT_SCRIPT)
    const moduleIndex = injected.indexOf('type="module"')
    expect(scriptIndex).toBeGreaterThanOrEqual(0)
    expect(scriptIndex).toBeLessThan(moduleIndex)
    expect(injected.indexOf('</head>')).toBeGreaterThan(scriptIndex)
  })
})
