/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

function read(relative: string): string {
  return readFileSync(resolve(process.cwd(), relative), 'utf8')
}

describe('Lotf craft contract', () => {
  const tokens = read('src/styles/tokens.css')
  const css = read('src/styles/global.css')

  it('uses pure-grey desktop chrome neutrals and a calm modal scrim', () => {
    const canvas = /--canvas:\s*(#[0-9a-f]{6})/i.exec(tokens)?.[1] ?? ''
    const frame = /--frame-border:\s*(#[0-9a-f]{6})/i.exec(tokens)?.[1] ?? ''
    expect(canvas.slice(1, 3)).toBe(canvas.slice(3, 5))
    expect(canvas.slice(3, 5)).toBe(canvas.slice(5, 7))
    expect(frame.slice(1, 3)).toBe(frame.slice(3, 5))
    expect(frame.slice(3, 5)).toBe(frame.slice(5, 7))
    const alpha = Number(/--scrim:\s*rgba\(0, 0, 0, (0\.\d+)\)/.exec(tokens)?.[1] ?? 0)
    expect(alpha).toBeGreaterThanOrEqual(0.9)
    expect(alpha).toBeLessThanOrEqual(0.92)
  })

  it('keeps one visible focus ring without duplicate field border colours', () => {
    expect(css).toMatch(
      /:focus-visible\s*\{\s*outline:\s*2px solid var\(--primary\);\s*outline-offset:\s*2px;/,
    )
    expect(css).not.toMatch(/\.input:focus,\s*\.select-trigger:focus,\s*\.keypad-key:focus/)
    expect(css).not.toMatch(/\.select-trigger:focus\s*\{[^}]*border-color:\s*var\(--primary\)/s)
    expect(css).not.toMatch(/\.keypad-key:focus\s*\{[^}]*border-color:\s*var\(--primary\)/s)
    expect(css).toMatch(/\.input\.invalid\s*\{\s*border-color:\s*var\(--loss\);/)
    expect(css).toContain('outline: 2px solid Highlight !important')
  })

  it('uses a restrained glass-tile material for tiles instead of the control bevel', () => {
    expect(css).toMatch(
      /\.glass-tile\s*\{\s*background-color:\s*var\(--glass-tile\);\s*box-shadow:\s*none;\s*\}/,
    )
    const pinPad = read('src/ui/PinPad.tsx')
    expect(pinPad).not.toContain('keypad-key glass-tint')
    expect(pinPad).toContain('keypad-key glass-tile')
    expect(read('src/ui/ProfileAvatar.tsx')).not.toContain('avatar glass-tint')
    expect(css).toContain(":root[data-glass='off'] .glass-tile")
    expect(css).toContain('.glass-tile,')
  })

  it('keeps chrome lift and glass-on last-bar border rules intact', () => {
    expect(css).toContain(
      ":root[data-glass='on'] .glass-chrome-stack {\n  box-shadow: var(--glass-chrome-lift);\n}",
    )
    expect(css).toContain(":root[data-glass='on'] .glass-chrome {\n  border-bottom-width: 0;")
    expect(css).toMatch(/\.bottom-pill\s*\{[^}]*gap:\s*2px;[^}]*padding:\s*4px;/s)
    expect(css).toMatch(/\.pill-item\s*\{[^}]*padding:\s*0 8px;/s)
  })

  it('allows card numbers and server URLs to wrap and aligns numeric values in RTL', () => {
    expect(css).toMatch(/\.card-number\s*\{[^}]*overflow-wrap:\s*anywhere;/s)
    expect(css).toMatch(
      /\.server-url,\s*\.server-url\.num\s*\{\s*overflow-wrap:\s*anywhere;\s*white-space:\s*normal;/,
    )
    expect(css).toMatch(
      /:root\[dir='rtl'\] input\.num:not\(\[dir='ltr'\]\)[\s\S]*?text-align:\s*right;/,
    )
    expect(css).toMatch(
      /\.num\s*\{\s*font-variant-numeric:\s*tabular-nums;\s*unicode-bidi:\s*isolate;\s*white-space:\s*nowrap;\s*\}/,
    )
    expect(css).toMatch(
      /input\.num,\s*textarea\.num,\s*\.keypad-key\.num\s*\{\s*direction:\s*ltr;\s*\}/,
    )
  })

  it('groups the wizard, strengthens pending/feed hierarchy and denses feed cadence', () => {
    expect(css).toMatch(/\.wizard-body\s*\{[^}]*gap:\s*16px;/s)
    expect(css).toMatch(
      /\.pending-title\s*\{[^}]*font-size:\s*16px;[^}]*line-height:\s*24px;[^}]*font-weight:\s*600;/s,
    )
    expect(css).toMatch(/\.feed-card\s*\{[^}]*padding:\s*12px 16px;/s)
    expect(css).toMatch(/\.amount\s*\{[^}]*font-size:\s*16px;[^}]*font-weight:\s*600;/s)
    expect(css).toMatch(/\.select-card\s*\{[^}]*color:\s*var\(--text-2\);/s)
    expect(css).toMatch(
      /\.select-card\.selected,\s*button\.glass-sub\.select-card\.selected:hover\s*\{[^}]*background-color:\s*var\(--primary-surface\);/s,
    )
    expect(css).toContain(":root[data-glass='off'] .glass-sub.select-card.selected")
    expect(css).not.toContain(":root[data-glass='off'] .select-card:not(.selected)")
    expect(css).toMatch(
      /\.font-sample\s*\{[^}]*background-color:\s*var\(--surface-container-lowest\);/s,
    )
    expect(css).toMatch(/\.home-page\s*\{[^}]*gap:\s*12px;/s)
    expect(css).toMatch(/\.pending-card\s*\{[^}]*gap:\s*8px;/s)
    expect(css).toMatch(/\.notice \.dot\s*\{[^}]*background:\s*var\(--text-2\);/s)
    expect(css).toMatch(
      /\.relation-amount\.profit\s*\{\s*color:\s*var\(--profit\);\s*\}[\s\S]*?\.relation-amount\.loss\s*\{\s*color:\s*var\(--loss\);\s*\}[\s\S]*?\.relation-amount\.muted\s*\{\s*color:\s*var\(--text-2\);\s*\}/,
    )
  })

  it('keeps selected menu avatar, sheet roles and outgoing card layout consistent', () => {
    expect(css).toMatch(
      /\.select-option\.selected \.avatar,\s*\n\.select-option\.selected \.avatar\.glass-tile,\s*\n\.select-option\.selected \.avatar-img\s*\{[^}]*background-color:\s*transparent;[^}]*border-color:\s*var\(--on-primary\);\s*color:\s*var\(--on-primary\);/s,
    )
    expect(read('src/ui/Sheet.tsx')).toContain('className="t-title sheet-title"')
    expect(css).toMatch(/\.sheet-close\s*\{\s*color:\s*var\(--primary\);\s*\}/)
    expect(css).toMatch(/\.pending-meta-row\s*\{[^}]*justify-content:\s*space-between;/s)
    expect(css).toMatch(/\.pending-meta-row \.pending-sub\s*\{[^}]*margin-top:\s*0;/s)
    expect(css).not.toContain('.pending-actions-end')
  })
})
