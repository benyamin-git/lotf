/// <reference types="node" />
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const OPAQUE_RUNGS = ['bg', 'surface-1', 'surface-2', 'surface-3', 'surface-4', 'surface-5']
const GLASS_BASELINE = '43b7f3e0a5f9022feaf59d5cdbf1d2caad4fc1d0728f2e66f48fca82fa829dbe'

function read(relative: string): string {
  return readFileSync(resolve(process.cwd(), relative), 'utf8')
}

function variables(css: string): Map<string, string> {
  const result = new Map<string, string>()
  for (const match of css.matchAll(/--([a-z0-9-]+):\s*([^;]+);/gi)) {
    const name = match[1]
    const value = match[2]
    if (name && value) result.set(name, value.trim().replace(/\s+/g, ' '))
  }
  return result
}

function luminance(hex: string): number {
  const normalized = hex.trim().replace('#', '')
  const channels = [0, 2, 4].map(
    (start) => Number.parseInt(normalized.slice(start, start + 2), 16) / 255,
  )
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0)
}

function contrast(foreground: string, background: string): number {
  const lighter = Math.max(luminance(foreground), luminance(background))
  const darker = Math.min(luminance(foreground), luminance(background))
  return (lighter + 0.05) / (darker + 0.05)
}

describe('Lotf OLED glass tokens', () => {
  const css = read('src/styles/tokens.css')
  const vars = variables(css)

  it('pins the ClyTrade v0.13.3 OLED glass and backdrop recipe', () => {
    const glass = Object.fromEntries(
      [...vars.entries()]
        .filter(
          ([name]) =>
            (name.startsWith('glass-') || name.startsWith('backdrop-')) &&
            name !== 'glass-blur' &&
            name !== 'backdrop-noise',
        )
        .sort(([left], [right]) => left.localeCompare(right)),
    )
    expect(Object.keys(glass)).toHaveLength(22)
    const digest = createHash('sha256').update(JSON.stringify(glass)).digest('hex')
    expect(digest).toBe(GLASS_BASELINE)
    expect(vars.get('backdrop-pool-a')).toBe('rgba(125, 174, 236, 0.09)')
    expect(vars.get('backdrop-pool-b')).toBe('rgba(125, 174, 236, 0.032)')
    expect(vars.get('glass-panel')).toBe('rgba(20, 20, 20, 0.14)')
    expect(vars.get('glass-sheet')).toBe('rgba(20, 20, 20, 0.14)')
    expect(vars.get('glass-menu')).toBe('rgba(20, 20, 20, 0.68)')
    expect(vars.get('glass-chrome')).toBe('rgba(0, 0, 0, 0.68)')
    expect(vars.get('glass-chrome-lift')).toBe(
      '0 8px 20px -6px rgba(0, 0, 0, 0.35), 0 2px 6px rgba(0, 0, 0, 0.18)',
    )
    expect(vars.get('glass-blur')).toBe('9px')
  })

  it('maps control borders to the theme outline only when glass is off', () => {
    expect(vars.get('outline')).toBe('#6c6c6c')
    expect(vars.get('app-control-outline')).toBe('#6c6c6c')
    expect(css).toMatch(/:root\s*\{[\s\S]*?--control-outline:\s*var\(--outline-variant\);/)
    expect(css).toMatch(
      /:root\[data-glass='off'\]\s*\{[^}]*--control-outline:\s*var\(--app-control-outline\);/s,
    )
  })

  it('keeps the opaque control outline at least 3:1 against every rung', () => {
    const outline = vars.get('app-control-outline')
    expect(outline).toMatch(/^#[0-9a-f]{6}$/i)
    for (const rung of OPAQUE_RUNGS) {
      const value = vars.get(rung)
      expect(value, `--${rung}`).toMatch(/^#[0-9a-f]{6}$/i)
      expect(contrast(outline ?? '', value ?? ''), `--${rung}`).toBeGreaterThanOrEqual(3)
    }
  })

  it('keeps primary and on-primary at or above 4.5:1', () => {
    const ratio = contrast(vars.get('on-primary') ?? '', vars.get('primary') ?? '')
    expect(ratio).toBeGreaterThanOrEqual(4.5)
  })
})

describe('Lotf glass CSS contract', () => {
  const css = read('src/styles/global.css')

  it('has one panel blur tier and no custom chrome blur', () => {
    expect(css).toContain('blur(var(--glass-blur)) saturate(115%)')
    expect(css).not.toContain('glass-chrome-blur')
    expect(css).not.toContain('saturate(150%)')
    expect(css).not.toContain('saturate(160%)')
  })

  it('ships the complete off, fallback and forced-colors blocks', () => {
    expect(css).toMatch(/:root\[data-glass='off'\]\s*\{[^}]*--control-outline:/s)
    expect(css).toContain(":root[data-glass='off'] .glass-backdrop")
    expect(css).toContain(":root[data-glass='on'] .glass-chrome-end")
    expect(css).toContain(":root[data-glass='on'] .glass-chrome-stack")
    expect(css).toMatch(
      /@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\)/,
    )
    expect(css).toContain('prefers-reduced-transparency: reduce')
    expect(css).toMatch(/@layer utilities\s*\{\s*@media \(forced-colors: active\)/)
    expect(css).toContain('outline: 2px solid Highlight !important')
  })
})
