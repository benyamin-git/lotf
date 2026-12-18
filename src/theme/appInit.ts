import type { FontMode, GlassMode, Language } from '../../shared/types'

export function applyDocumentPreferences(lang: Language, font: FontMode, glass?: GlassMode): void {
  const root = document.documentElement
  root.lang = lang
  root.dir = lang === 'fa' ? 'rtl' : 'ltr'
  root.dataset.font = font === 'system' ? 'system' : 'app'
  if (glass) root.dataset.glass = glass
  else if (root.dataset.glass !== 'on' && root.dataset.glass !== 'off') root.dataset.glass = 'on'
}

export const APP_INIT_SCRIPT =
  "(function(){try{var s=localStorage;var l=s.getItem('lotf.language')==='fa'?'fa':'en';var f=s.getItem('lotf.font')==='system'?'system':'app';var g=s.getItem('lotf.glass')==='off'?'off':'on';var r=document.documentElement;r.lang=l;r.dir=l==='fa'?'rtl':'ltr';r.dataset.font=f;r.dataset.glass=g}catch(e){var r=document.documentElement;r.lang='en';r.dir='ltr';r.dataset.font='app';r.dataset.glass='on'}})()"

export function injectAppInit(html: string): string {
  const head = /<head[^>]*>/i.exec(html)
  if (!head || head.index === undefined) return html
  const insertAt = head.index + head[0].length
  const tag = `<script>${APP_INIT_SCRIPT}</script>`
  return `${html.slice(0, insertAt)}\n    ${tag}${html.slice(insertAt)}`
}
