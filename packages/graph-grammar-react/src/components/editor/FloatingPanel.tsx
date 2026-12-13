import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

/**
 * A small panel that floats above the editor: drag it by its title bar, close
 * it with the X or Escape. It opens beside `anchor` (the button that opened
 * it) and is portalled into the surrounding `.gg-root`, so the theme still
 * applies and nothing it sits over clips it.
 */
export function FloatingPanel({
  title,
  anchor,
  onClose,
  children,
}: {
  title: ReactNode
  anchor: HTMLElement | null
  onClose: () => void
  children: ReactNode
}) {
  const WIDTH = 440
  const [pos, setPos] = useState(() => {
    const r = anchor?.getBoundingClientRect()
    if (!r) return { x: 80, y: 80 }
    // Prefer the left of the anchor (the inspector sits on the right); keep it on screen.
    const x = Math.max(8, Math.min(r.left - WIDTH - 12, window.innerWidth - WIDTH - 8))
    const y = Math.max(8, Math.min(r.top - 20, window.innerHeight - 200))
    return { x, y }
  })
  const drag = useRef<{ dx: number; dy: number } | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const host = anchor?.closest('.gg-root') ?? document.body
  return createPortal(
    <div className="float-panel" style={{ left: pos.x, top: pos.y, width: WIDTH }}>
      <div
        className="float-panel-head"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d) return
          const x = Math.max(0, Math.min(e.clientX - d.dx, window.innerWidth - 60))
          const y = Math.max(0, Math.min(e.clientY - d.dy, window.innerHeight - 30))
          setPos({ x, y })
        }}
        onPointerUp={() => {
          drag.current = null
        }}
      >
        <span className="float-panel-title">{title}</span>
        <button className="icon-btn" title="Close (Esc)" onClick={onClose}>
          <X size={13} />
        </button>
      </div>
      <div className="float-panel-body">{children}</div>
    </div>,
    host,
  )
}
