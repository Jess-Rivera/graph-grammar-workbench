import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { GripVertical, Maximize2, Minus, Plus, X } from 'lucide-react'
import { useAppEvent } from '../../AppContext.tsx'
import { RuleCard } from './RuleCard.tsx'

const GAP = 48
const MIN_K = 0.1
const MAX_K = 2
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

interface View {
  k: number
  x: number
  y: number
}

/**
 * The rule authoring view: an infinite canvas of rule cards. Each card is a
 * whole rule editor (title bar, toolbar, LHS / RHS panels and their text boxes).
 * Drag empty space to pan, wheel over empty space to zoom, drag a card by its
 * grip to move it. A plain click in the rule list shows just that rule; Ctrl+click
 * adds it beside the others; "Linked" opens a whole decision set at once.
 */
export function RuleEditor() {
  // re-render when the open set or the active rule changes
  const app = useAppEvent('selectRule')
  const open = app.openRules
  const boardRef = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>({ k: 1, x: 24, y: 24 })
  const viewRef = useRef(view)
  viewRef.current = view
  const [, tick] = useReducer((x: number) => x + 1, 0)
  // a new card is as big as the board was when it opened
  const cardSize = useRef({ w: 900, h: 600 })

  const measure = () => {
    const b = boardRef.current
    if (b && b.clientWidth > 0) {
      cardSize.current = {
        w: Math.max(640, Math.round(b.clientWidth - 48)),
        h: Math.max(440, Math.round(b.clientHeight - 48)),
      }
    }
  }

  // Give each newly opened card a spot to the right of the others.
  const key = open.map((r) => r.id).join(',')
  const measured = useRef(false)
  useLayoutEffect(() => {
    if (!measured.current) measure()
    measured.current = true
    // one rule on its own always opens at the origin, in view
    if (open.length === 1) {
      app.cardPos[open[0].id] = { x: 0, y: 0 }
      setView({ k: 1, x: 24, y: 24 })
      tick()
    }
    let right = -GAP
    for (const r of open) {
      const p = app.cardPos[r.id]
      const el = boardRef.current?.querySelector<HTMLElement>(`[data-card="${r.id}"]`)
      if (p) right = Math.max(right, p.x + (el?.offsetWidth ?? cardSize.current.w))
    }
    let fresh = 0
    for (const r of open) {
      if (app.cardPos[r.id]) continue
      app.cardPos[r.id] = { x: right + GAP, y: 0 }
      right += GAP + cardSize.current.w
      fresh++
    }
    if (fresh > 0) {
      tick()
      // bring a newly opened group into view
      if (open.length > 1) requestAnimationFrame(() => fit())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  // Wheel over empty canvas zooms around the pointer. Over a card the card's own
  // editor handles the wheel.
  useEffect(() => {
    const b = boardRef.current
    if (!b) return
    const onWheel = (e: WheelEvent) => {
      if ((e.target as Element).closest('.rule-card')) return
      e.preventDefault()
      const r = b.getBoundingClientRect()
      const px = e.clientX - r.left
      const py = e.clientY - r.top
      const v = viewRef.current
      const k = clamp(v.k * Math.pow(1.0015, -e.deltaY), MIN_K, MAX_K)
      setView({ k, x: px - ((px - v.x) / v.k) * k, y: py - ((py - v.y) / v.k) * k })
    }
    b.addEventListener('wheel', onWheel, { passive: false })
    return () => b.removeEventListener('wheel', onWheel)
  }, [])

  /** Zoom and pan so every open card is in view. */
  const fit = () => {
    const b = boardRef.current
    if (!b) return
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (const el of b.querySelectorAll<HTMLElement>('[data-card]')) {
      const p = app.cardPos[el.dataset.card!]
      if (!p) continue
      x0 = Math.min(x0, p.x)
      y0 = Math.min(y0, p.y)
      x1 = Math.max(x1, p.x + el.offsetWidth)
      y1 = Math.max(y1, p.y + el.offsetHeight)
    }
    if (x0 === Infinity) return
    const pad = 24
    const k = clamp(Math.min((b.clientWidth - pad * 2) / (x1 - x0), (b.clientHeight - pad * 2) / (y1 - y0)), MIN_K, 1)
    setView({
      k,
      x: (b.clientWidth - (x1 - x0) * k) / 2 - x0 * k,
      y: (b.clientHeight - (y1 - y0) * k) / 2 - y0 * k,
    })
  }

  const zoomBy = (factor: number) => {
    const b = boardRef.current
    if (!b) return
    const v = viewRef.current
    const px = b.clientWidth / 2
    const py = b.clientHeight / 2
    const k = clamp(v.k * factor, MIN_K, MAX_K)
    setView({ k, x: px - ((px - v.x) / v.k) * k, y: py - ((py - v.y) / v.k) * k })
  }

  /** Follow the pointer until it is released; `move` gets the distance in canvas units. */
  const track = (e: React.PointerEvent, move: (dx: number, dy: number) => void) => {
    e.preventDefault()
    const sx = e.clientX
    const sy = e.clientY
    const k = viewRef.current.k
    const onMove = (ev: PointerEvent) => move((ev.clientX - sx) / k, (ev.clientY - sy) / k)
    const up = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', up)
  }

  const startPan = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as Element).closest('.rule-card, .board-zoom')) return
    const v0 = viewRef.current
    const k = v0.k
    track(e, (dx, dy) => setView({ k, x: v0.x + dx * k, y: v0.y + dy * k }))
  }

  const startCardMove = (e: React.PointerEvent, id: string) => {
    if (e.button !== 0) return
    e.stopPropagation()
    app.focusRule(id)
    const p0 = app.cardPos[id] ?? { x: 0, y: 0 }
    track(e, (dx, dy) => {
      app.cardPos[id] = { x: Math.round(p0.x + dx), y: Math.round(p0.y + dy) }
      tick()
    })
  }

  if (open.length === 0) {
    return (
      <div className="rule-editor">
        <div className="empty-hint">No rule selected. Create one with “+ New rule”.</div>
      </div>
    )
  }

  return (
    <div className="rule-board" ref={boardRef} onPointerDown={startPan}>
      <div className="rule-board-surface" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        {open.map((rule) => {
          const pos = app.cardPos[rule.id] ?? { x: 0, y: 0 }
          const active = rule.id === app.activeRuleId
          return (
            <div
              key={rule.id}
              data-card={rule.id}
              className={'rule-card' + (active ? ' active' : '')}
              style={{
                left: pos.x,
                top: pos.y,
                width: cardSize.current.w,
                height: cardSize.current.h,
                zIndex: active ? 2 : 1,
                borderTopColor: rule.color || undefined,
              }}
              onPointerDownCapture={() => app.focusRule(rule.id)}
            >
              <div className="card-bar" title="Drag to move this rule" onPointerDown={(e) => startCardMove(e, rule.id)}>
                <GripVertical size={14} className="card-grip" />
                <span className="card-name">{rule.name || 'Untitled rule'}</span>
                {open.length > 1 && (
                  <button
                    className="icon-btn"
                    title="Take this rule off the canvas"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => app.closeRule(rule.id)}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
              <RuleCard rule={rule} />
            </div>
          )
        })}
      </div>
      <div className="board-zoom">
        <button title="Zoom out" onClick={() => zoomBy(1 / 1.25)}>
          <Minus size={14} />
        </button>
        <button title="Fit every open rule in view" onClick={fit}>
          <Maximize2 size={13} /> {Math.round(view.k * 100)}%
        </button>
        <button title="Zoom in" onClick={() => zoomBy(1.25)}>
          <Plus size={14} />
        </button>
      </div>
    </div>
  )
}
