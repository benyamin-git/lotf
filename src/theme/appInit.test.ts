import { beforeEach, describe, expect, it } from 'vitest'
import { APP_INIT_SCRIPT, applyDocumentPreferences, injectAppInit } from './appInit'

function resetDocument() {
  const html = document.documentElement
  html.lang = ''
  html.dir = ''
  html.removeAttribute('data-font')
}

beforeEach(() => {
  localStorage.clear()
  resetDocument()
})

describe('applyDocumentPreferences', () => {
  it('sets English LTR and App font by default', () => {
    applyDocumentPreferences('en', 'app')
    expect(document.documentElement.lang).toBe('en')
    expect(document.documentElement.dir).toBe('ltr')
    expect(document.documentElement.dataset.font).toBe('app')
  })

  it('sets Persian RTL and System font', () => {
    applyDocumentPreferences('fa', 'system')
    expect(document.documentElement.lang).toBe('fa')
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.dataset.font).toBe('system')
  })
})

describe('APP_INIT_SCRIPT', () => {
  it('applies defaults before paint with an empty storage', () => {
    new Function(APP_INIT_SCRIPT)()
    expect(document.documentElement.lang).toBe('en')
    expect(document.documentElement.dir).toBe('ltr')
    expect(document.documentElement.dataset.font).toBe('app')
  })

  it('reads stored language and font preferences', () => {
    localStorage.setItem('lotf.language', 'fa')
    localStorage.setItem('lotf.font', 'system')
    new Function(APP_INIT_SCRIPT)()
    expect(document.documentElement.lang).toBe('fa')
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.dataset.font).toBe('system')
  })

  it('ignores invalid stored values', () => {
    localStorage.setItem('lotf.language', 'de')
    localStorage.setItem('lotf.font', 'mono')
    new Function(APP_INIT_SCRIPT)()
    expect(document.documentElement.lang).toBe('en')
    expect(document.documentElement.dir).toBe('ltr')
    expect(document.documentElement.dataset.font).toBe('app')
  })
})

describe('injectAppInit', () => {
  it('injects the script into head before the module entry script', () => {
    const html =
      '<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>Lotf</title></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>'
    const injected = injectAppInit(html)
    expect(injected).toContain('<script>')
    expect(injected).toContain('lotf.language')
    const scriptIndex = injected.indexOf(APP_INIT_SCRIPT)
    const moduleIndex = injected.indexOf('type="module"')
    expect(scriptIndex).toBeGreaterThanOrEqual(0)
    expect(scriptIndex).toBeLessThan(moduleIndex)
    expect(injected.indexOf('</head>')).toBeGreaterThan(scriptIndex)
  })
})
