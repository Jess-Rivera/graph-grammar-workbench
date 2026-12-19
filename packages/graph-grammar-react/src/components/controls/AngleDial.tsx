import { useRef } from 'react'
import { normAngle } from '../../layout/types.ts'

/**
 * A small angle wheel, like the lighting-angle dial in an image editor. Drag
 * anywhere on it to point the needle; hold Shift to snap to 15° steps. Angles
 * read 0 = right, 90 = up, counter-clockwise.
 */
export function AngleDial({
  value,
  onChange,
  size = 30,
  title,
}: {
  value: number
  onChange: (deg: number) => void
  size?: number
  title?: string
}) {
  const ref = useRef<SVGSVGElement>(null)
  const r = size / 2
  const rad = (value * Math.PI) / 180
  const tipX = r + Math.cos(rad) * (r - 3)
  const tipY = r - Math.sin(rad) * (r - 3)

  const angleAt = (e: React.PointerEvent) => {
    const box = ref.current!.getBoundingClientRect()
    const dx = e.clientX - (box.left + box.width / 2)
    const dy = e.clientY - (box.top + box.height / 2)
    if (dx === 0 && dy === 0) return
    let deg = (Math.atan2(-dy, dx) * 180) / Math.PI
    deg = e.shiftKey ? Math.round(deg / 15) * 15 : Math.round(deg)
    const next = normAngle(deg)
    if (next !== value) onChange(next)
  }

  return (
    <svg
      ref={ref}
      className="angle-dial"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="slider"
      aria-valuemin={0}
      aria-valuemax={359}
      aria-valuenow={value}
      aria-label={title ?? 'Angle'}
      tabIndex={0}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        angleAt(e)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) angleAt(e)
      }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 15 : 1
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') onChange(normAngle(value + step))
        else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') onChange(normAngle(value - step))
        else return
        e.preventDefault()
      }}
    >
      <title>{title ?? 'Drag to set the angle (Shift snaps to 15°)'}</title>
      <circle className="angle-dial-ring" cx={r} cy={r} r={r - 1} />
      <line className="angle-dial-needle" x1={r} y1={r} x2={tipX} y2={tipY} />
      <circle className="angle-dial-hub" cx={r} cy={r} r={2} />
    </svg>
  )
}
