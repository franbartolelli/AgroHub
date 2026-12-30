import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CSSProperties } from 'react'

export type DropdownOption = {
  value: string
  label: string
  disabled?: boolean
}

export default function DropdownSelect({
  value,
  options,
  onChange,
  placeholder,
  required = false,
  disabled = false,
  iconOnly = false,
  menuMinWidth = 0,
}: {
  value: string
  options: DropdownOption[]
  onChange: (value: string) => void
  placeholder?: string
  required?: boolean
  disabled?: boolean
  iconOnly?: boolean
  menuMinWidth?: number
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const [menuStyle, setMenuStyle] = useState<CSSProperties>()
  const listId = useId()
  const selected = options.find((option) => option.value === value)
  const label = selected?.label ?? placeholder ?? ''

  useEffect(() => {
    if (!open) return
    function updatePosition() {
      const bounds = triggerRef.current?.getBoundingClientRect()
      if (!bounds) return

      const spaceBelow = window.innerHeight - bounds.bottom - 10
      const spaceAbove = bounds.top - 10
      const openAbove = spaceBelow < 200 && spaceAbove > spaceBelow
      const availableSpace = openAbove ? spaceAbove : spaceBelow
      const width = Math.min(
        Math.max(bounds.width, menuMinWidth),
        window.innerWidth - 16,
      )
      const left = Math.max(8, Math.min(bounds.left, window.innerWidth - width - 8))
      setMenuStyle({
        position: 'fixed',
        zIndex: 1100,
        left,
        width,
        top: openAbove ? bounds.top - 6 : bounds.bottom + 6,
        maxHeight: Math.max(60, Math.min(250, availableSpace - 8)),
        transform: openAbove ? 'translateY(-100%)' : undefined,
      })
    }

    updatePosition()
    function closeOutside(event: PointerEvent) {
      const target = event.target as Node
      if (
        !containerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false)
      }
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [menuMinWidth, open])

  useEffect(() => {
    if (!open) return
    const selectedIndex = options.findIndex(
      (option) => option.value === value && !option.disabled,
    )
    const firstEnabledIndex = options.findIndex((option) => !option.disabled)
    const focusIndex = selectedIndex >= 0 ? selectedIndex : firstEnabledIndex
    if (focusIndex >= 0) optionRefs.current[focusIndex]?.focus()
  }, [open, options, value])

  function handleOptionKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    const enabled = options
      .map((option, optionIndex) => ({ option, optionIndex }))
      .filter(({ option }) => !option.disabled)
      .map(({ optionIndex }) => optionIndex)
    const position = enabled.indexOf(index)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const direction = event.key === 'ArrowDown' ? 1 : -1
      const nextPosition = (position + direction + enabled.length) % enabled.length
      optionRefs.current[enabled[nextPosition]]?.focus()
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      const nextIndex = event.key === 'Home' ? enabled[0] : enabled[enabled.length - 1]
      optionRefs.current[nextIndex]?.focus()
    } else if (event.key === 'Escape') {
      setOpen(false)
      triggerRef.current?.focus()
    }
  }

  return (
    <div className="dropdown-select" ref={containerRef}>
      <button
        ref={triggerRef}
        className={[
          'dropdown-select-trigger',
          iconOnly ? 'icon-only' : '',
          iconOnly && value !== '' ? 'has-value' : '',
        ].filter(Boolean).join(' ')}
        type="button"
        aria-label={iconOnly ? (label ? `Campaña: ${label}` : 'Seleccionar campaña') : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-required={required}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (
            event.key === 'ArrowDown' ||
            event.key === 'ArrowUp' ||
            event.key === 'Enter' ||
            event.key === ' '
          ) {
            if (!open) {
              event.preventDefault()
              setOpen(true)
            }
          }
        }}
      >
        {(!iconOnly || selected) && (
          <span className={!selected && placeholder ? 'dropdown-select-placeholder' : undefined}>
            {iconOnly && value === '' ? '' : label}
          </span>
        )}
        {(!iconOnly || value === '') && (
          <span className="dropdown-select-chevron" aria-hidden="true">⌄</span>
        )}
      </button>
      {open && !disabled && (
        createPortal(
        <div
          ref={menuRef}
          className="dropdown-select-menu"
          id={listId}
          role="listbox"
          style={menuStyle ?? { visibility: 'hidden' }}
        >
          {options.map((option, index) => (
            <button
              ref={(element) => { optionRefs.current[index] = element }}
              className={[
                'dropdown-select-option',
                option.value === value ? 'active' : '',
              ].filter(Boolean).join(' ')}
              type="button"
              role="option"
              aria-selected={option.value === value}
              disabled={option.disabled}
              key={option.value}
              onClick={() => {
                onChange(option.value)
                setOpen(false)
                triggerRef.current?.focus()
              }}
              onKeyDown={(event) => handleOptionKeyDown(event, index)}
            >
              {option.label}
            </button>
          ))}
        </div>,
        document.body,
        )
      )}
    </div>
  )
}
