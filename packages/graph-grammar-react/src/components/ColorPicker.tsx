import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { hexToHsv, hsvToHex, parseHex, type Hsv } from '../colors.ts'

const WIDTH = 208
const HEIGHT = 232

/** Turn a pointer position over `el` into 0-1 across and down (clamped). */
function within(el: HTMLElement, e: React.PointerEvent): { x: number; y: number } {
  const r = el.getBoundingClientRect()
  return {
    x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
    y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
  }
}

/**
 * A colour swatch that opens an HSV picker: a saturation / brightness square, a
 * hue bar and a hex box (`#1F51FF`, `1f51ff` or `#f80`). The swatch itself is
 * the button, so the caller styles it through `className`. Calls `onChange` with
 * a lower-case `#rrggbb` while you drag or type a valid code.
 */
export function ColorPicker({
  value,
  onChange,
  className,
  title,
}: {
  value: string
  onChange: (hex: string) => void
  className?: string
  title?: string
}) {
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState({ left: 0, top: 0 })
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value))
  const [text, setText] = useState(value)
  const button = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)

  // Follow outside changes (undo, another picker, a reset) unless it is the
  // colour this picker just made, which would otherwise snap the hue to 0 for greys.
  const mine = useRef(value)
  useEffect(() => {
    if (value === mine.current) return
    mine.current = value
    setHsv(hexToHsv(value))
    setText(value)
  }, [value])

  const push = (next: Hsv) => {
    const hex = hsvToHex(next)
    setHsv(next)
    setText(hex)
    mine.current = hex
    onChange(hex)
  }

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      const t = e.target as Node
      if (!pop.current?.contains(t) && !button.current?.contains(t)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const toggle = () => {
    if (!open && button.current) {
      const r = button.current.getBoundingClientRect()
      setAt({
        left: Math.max(4, Math.min(r.left, window.innerWidth - WIDTH - 4)),
        top: r.bottom + 4 + HEIGHT > window.innerHeight ? Math.max(4, r.top - HEIGHT - 4) : r.bottom + 4,
      })
    }
    setOpen(!open)
  }

  const drag = (apply: (p: { x: number; y: number }) => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      apply(within(e.currentTarget, e))
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) apply(within(e.currentTarget, e))
    },
  })

  const hue = hsvToHex({ h: hsv.h, s: 1, v: 1 })
  const root = button.current?.closest('.gg-root') ?? document.body

  return (
    <>
      <button
        ref={button}
        type="button"
        className={className}
        style={{ background: value }}
        title={title}
        aria-label={title}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation()
          toggle()
        }}
      />
      {open &&
        createPortal(
          <div
            ref={pop}
            className="color-pop"
            style={{ left: at.left, top: at.top, width: WIDTH }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="cp-sv"
              style={{ background: hue }}
              {...drag(({ x, y }) => push({ h: hsv.h, s: x, v: 1 - y }))}
            >
              <span className="cp-thumb" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }} />
            </div>
            <div className="cp-hue" {...drag(({ x }) => push({ ...hsv, h: x * 360 }))}>
              <span className="cp-thumb" style={{ left: `${(hsv.h / 360) * 100}%`, top: '50%' }} />
            </div>
            <div className="cp-row">
              <span className="cp-chip" style={{ background: value }} />
              <input
                className="cp-hex"
                value={text}
                spellCheck={false}
                maxLength={7}
                aria-label="Hex colour"
                onChange={(e) => {
                  setText(e.target.value)
                  const hex = parseHex(e.target.value)
                  if (hex) {
                    setHsv(hexToHsv(hex))
                    mine.current = hex
                    onChange(hex)
                  }
                }}
                onBlur={() => setText(value)}
              />
            </div>
          </div>,
          root,
        )}
    </>
  )
}
