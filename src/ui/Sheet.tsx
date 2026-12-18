import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../i18n'
import { Button } from './Button'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

export interface SheetProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  labelledBy?: string
}

export function Sheet({ open, title, onClose, children, footer, labelledBy }: SheetProps) {
  const { t } = useI18n()
  const sheetRef = useRef<HTMLElement | null>(null)
  const portalRef = useRef<HTMLDivElement | null>(null)
  const onCloseRef = useRef(onClose)
  const generatedId = useId()
  const titleId = labelledBy ?? generatedId

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const sheet = sheetRef.current
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const layer = portalRef.current
    const marked: Array<{ element: HTMLElement; ariaHidden: string | null; inert: boolean }> = []
    if (layer) {
      for (const child of Array.from(document.body.children)) {
        if (child === layer || !(child instanceof HTMLElement)) continue
        if (['SCRIPT', 'STYLE', 'LINK', 'META'].includes(child.tagName)) continue
        marked.push({
          element: child,
          ariaHidden: child.getAttribute('aria-hidden'),
          inert: child.hasAttribute('inert'),
        })
        child.setAttribute('aria-hidden', 'true')
        child.setAttribute('inert', '')
      }
    }
    if (sheet) {
      const body = sheet.querySelector<HTMLElement>('.sheet-body')
      const firstField = body?.querySelector<HTMLElement>(
        'input:not([disabled]), textarea:not([disabled]), select:not([disabled])',
      )
      const first =
        firstField ??
        body?.querySelector<HTMLElement>(FOCUSABLE) ??
        sheet.querySelector<HTMLElement>(FOCUSABLE) ??
        sheet
      first.focus()
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const container = sheetRef.current
      if (!container) return
      const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE))
      if (focusables.length === 0) {
        event.preventDefault()
        container.focus()
        return
      }
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (!first || !last) return
      const active = document.activeElement
      if (event.shiftKey) {
        if (active === first || !container.contains(active)) {
          event.preventDefault()
          last.focus()
        }
      } else if (active === last || !container.contains(active)) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      for (const entry of marked) {
        if (entry.ariaHidden === null) entry.element.removeAttribute('aria-hidden')
        else entry.element.setAttribute('aria-hidden', entry.ariaHidden)
        if (!entry.inert) entry.element.removeAttribute('inert')
      }
      if (previous?.isConnected) previous.focus()
    }
  }, [open])

  if (!open) return null

  return createPortal(
    <div ref={portalRef} className="sheet-layer">
      <div className="scrim" aria-hidden="true" onClick={onClose} />
      <section
        ref={sheetRef}
        className="sheet glass-panel glass-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-title-row">
          <h2 className="t-title sheet-title" id={titleId}>
            {title}
          </h2>
          <Button variant="text" className="sheet-close" onClick={onClose}>
            {t('sheet.close')}
          </Button>
        </div>
        <div className="sheet-body" tabIndex={0}>
          {children}
        </div>
        {footer ? <div className="sheet-footer">{footer}</div> : null}
      </section>
    </div>,
    document.body,
  )
}
