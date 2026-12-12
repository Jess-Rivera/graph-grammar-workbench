import { useCallback, useEffect, useRef, useState } from 'react'
import { useNodeHighlight } from './nodeHighlight.ts'

export interface NodePickerOption {
  id: string
  label: string
}

interface Props {
  value: string | null | undefined
  options: NodePickerOption[]
  onChange: (id: string) => void
  placeholder: string
  className?: string
  title?: string
}

/**
 * A node dropdown that highlights each node on the canvas while you move
 * through the list (mouse or arrow keys). A native <select> cannot do this:
 * the browser sends no hover events for the items of an open native list.
 */
export function NodePicker({ value, options, onChange, placeholder, className, title }: Props) {
  const { set: setHighlight } = useNodeHighlight()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [pos, setPos] = useState<{ left: number; top: number; minWidth: number; maxHeight: number } | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const current = options.find((o) => o.id === value)

  const openList = () => {
    const r = buttonRef.current?.getBoundingClientRect()
    if (r)
      setPos({
        left: r.left,
        top: r.bottom + 2,
        minWidth: r.width,
        maxHeight: Math.max(120, window.innerHeight - r.bottom - 10),
      })
    setActive(
      Math.max(
        0,
        options.findIndex((o) => o.id === value),
      ),
    )
    setOpen(true)
  }
  const closeList = useCallback(
    (keepHighlight: string | null) => {
      setOpen(false)
      setHighlight(keepHighlight)
    },
    [setHighlight],
  )
  const choose = (id: string) => {
    onChange(id)
    closeList(id)
    buttonRef.current?.focus()
  }

  // While the list is open, the canvas highlight follows the active option.
  const activeId = open ? (options[active]?.id ?? null) : null
  useEffect(() => {
    if (open) setHighlight(activeId)
  }, [open, activeId, setHighlight])

  // Close on a click outside, on a scroll outside the list, or on a window resize.
  useEffect(() => {
    if (!open) return
    const inside = (t: EventTarget | null) =>
      !!t && (listRef.current?.contains(t as Node) || buttonRef.current?.contains(t as Node))
    const onDown = (e: PointerEvent) => {
      if (!inside(e.target)) closeList(null)
    }
    const onScroll = (e: Event) => {
      if (!listRef.current?.contains(e.target as Node)) closeList(null)
    }
    const onResize = () => closeList(null)
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onResize)
    }
  }, [open, closeList])

  // Keep the active option in view when the arrow keys move it.
  useEffect(() => {
    if (open) listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        openList()
      }
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(options.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const o = options[active]
      if (o) choose(o.id)
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') e.preventDefault()
      closeList(current?.id ?? null)
    }
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={'node-picker ' + (className ?? '')}
        title={title}
        disabled={options.length === 0}
        onClick={() => (open ? closeList(current?.id ?? null) : openList())}
        onKeyDown={onKeyDown}
        onMouseEnter={() => !open && setHighlight(current?.id ?? null)}
        onMouseLeave={() => !open && setHighlight(null)}
        onFocus={() => !open && setHighlight(current?.id ?? null)}
        onBlur={() => !open && setHighlight(null)}
      >
        {current ? current.label : placeholder} <span className="node-picker-caret">▾</span>
      </button>
      {open && pos && (
        <ul
          ref={listRef}
          className="node-picker-list"
          role="listbox"
          style={{ position: 'fixed', left: pos.left, top: pos.top, minWidth: pos.minWidth, maxHeight: pos.maxHeight }}
        >
          {options.map((o, i) => (
            <li
              key={o.id}
              role="option"
              aria-selected={o.id === value}
              className={'node-picker-option' + (i === active ? ' active' : '') + (o.id === value ? ' selected' : '')}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()} // keep focus on the button
              onClick={(e) => {
                e.preventDefault() // inside a <label>, stop the click from re-opening the list
                choose(o.id)
              }}
            >
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
