import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'

export interface SelectOption {
  value: string
  label: ReactNode
  leading?: ReactNode
}

export interface SelectFieldProps {
  id: string
  label: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  disabled?: boolean
}

interface MenuPlacement {
  left: number
  width: number
  maxHeight: number
  top?: number
  bottom?: number
}

function computePlacement(trigger: HTMLElement): MenuPlacement {
  const rect = trigger.getBoundingClientRect()
  const margin = 8
  const gap = 4
  const viewportWidth = window.innerWidth || 390
  const viewportHeight = window.innerHeight || 844
  const width = Math.round(rect.width) || 240
  const left = Math.max(margin, Math.min(rect.left, viewportWidth - margin - width))
  const below = viewportHeight - rect.bottom - gap - margin
  const above = rect.top - gap - margin
  const openAbove = below < 180 && above > below
  return {
    left,
    width,
    maxHeight: Math.max(96, Math.min(320, openAbove ? above : below)),
    ...(openAbove ? { bottom: viewportHeight - rect.top + gap } : { top: rect.bottom + gap }),
  }
}

export function SelectField({
  id,
  label,
  value,
  options,
  onChange,
  disabled = false,
}: SelectFieldProps) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [placement, setPlacement] = useState<MenuPlacement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLUListElement | null>(null)
  const labelId = `${id}-label`
  const listboxId = `${id}-listbox`
  const selected = options.find((option) => option.value === value)
  const selectedIndex = options.findIndex((option) => option.value === value)

  const openMenu = useCallback(() => {
    if (disabled) return
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0)
    setOpen(true)
  }, [disabled, selectedIndex])

  const closeMenu = useCallback(() => {
    setOpen(false)
  }, [])

  const choose = useCallback(
    (index: number) => {
      const option = options[index]
      if (!option) return
      onChange(option.value)
      setOpen(false)
      triggerRef.current?.focus()
    },
    [onChange, options],
  )

  useLayoutEffect(() => {
    if (!open) return
    const trigger = triggerRef.current
    if (!trigger) return
    const update = () => setPlacement(computePlacement(trigger))
    update()
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return
      update()
    }
    window.addEventListener('resize', update)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    function onDocumentPointerDown(event: Event) {
      const target = event.target
      if (!(target instanceof Node)) return
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return
      }
      setOpen(false)
    }
    document.addEventListener('pointerdown', onDocumentPointerDown)
    document.addEventListener('mousedown', onDocumentPointerDown)
    return () => {
      document.removeEventListener('pointerdown', onDocumentPointerDown)
      document.removeEventListener('mousedown', onDocumentPointerDown)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const activeOption = document.getElementById(`${id}-option-${activeIndex}`)
    activeOption?.scrollIntoView?.({ block: 'nearest' })
  }, [activeIndex, id, open])

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return
    if (!open) {
      if (
        event.key === 'ArrowDown' ||
        event.key === 'ArrowUp' ||
        event.key === 'Enter' ||
        event.key === ' '
      ) {
        event.preventDefault()
        if (options.length === 0) return
        if (event.key === 'ArrowUp') {
          setActiveIndex(selectedIndex >= 0 ? selectedIndex : options.length - 1)
          setOpen(true)
          return
        }
        openMenu()
      }
      return
    }
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setActiveIndex((index) => (options.length ? (index + 1) % options.length : 0))
        break
      case 'ArrowUp':
        event.preventDefault()
        setActiveIndex((index) =>
          options.length ? (index - 1 + options.length) % options.length : 0,
        )
        break
      case 'Home':
        event.preventDefault()
        setActiveIndex(0)
        break
      case 'End':
        event.preventDefault()
        setActiveIndex(Math.max(options.length - 1, 0))
        break
      case 'Enter':
      case ' ':
        event.preventDefault()
        choose(activeIndex)
        break
      case 'Escape':
        event.preventDefault()
        event.stopPropagation()
        closeMenu()
        break
      case 'Tab':
        closeMenu()
        break
      default:
        break
    }
  }

  return (
    <div className="field">
      <label className="field-label" id={labelId} htmlFor={id}>
        {label}
      </label>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        className="select-trigger glass-field"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${labelId} ${id}-value`}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={open ? `${id}-option-${activeIndex}` : undefined}
        disabled={disabled}
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={handleKeyDown}
      >
        <span className="select-value" id={`${id}-value`}>
          {selected?.leading}
          {selected ? <span>{selected.label}</span> : null}
        </span>
        <ChevronDown className="icon muted" aria-hidden="true" />
      </button>
      {open && placement
        ? createPortal(
            <ul
              ref={menuRef}
              id={listboxId}
              role="listbox"
              className="glass-panel glass-menu select-menu"
              aria-labelledby={labelId}
              style={{
                left: placement.left,
                top: placement.top,
                bottom: placement.bottom,
                width: placement.width,
                maxHeight: placement.maxHeight,
              }}
              onMouseDown={(event) => event.preventDefault()}
            >
              {options.map((option, index) => {
                const isSelected = option.value === value
                const isActive = index === activeIndex
                return (
                  <li
                    key={option.value}
                    id={`${id}-option-${index}`}
                    role="option"
                    aria-selected={isSelected}
                    className={`select-option${isActive ? ' active' : ''}${isSelected ? ' selected' : ''}`}
                    onPointerEnter={() => setActiveIndex(index)}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => choose(index)}
                  >
                    <span className="option-main">
                      {option.leading}
                      <span>{option.label}</span>
                    </span>
                    {isSelected ? <Check className="icon check" aria-hidden="true" /> : null}
                  </li>
                )
              })}
            </ul>,
            document.body,
          )
        : null}
    </div>
  )
}
