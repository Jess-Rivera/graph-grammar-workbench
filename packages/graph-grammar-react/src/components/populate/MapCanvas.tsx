import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { GNode } from 'graph-grammar'
import type { AppState } from '../../state.ts'
import { GRID_SPACING } from '../../layout/index.ts'
import { darken, isHexColor, labelColor } from '../../colors.ts'
import type { NodeStyleResolver } from '../../nodeStyle.ts'
import { heatColor, valueRange, type MapLayer, type MapPoint } from '../../mapLayers.ts'

// ============================================================================
// MapCanvas: the Generate tab's view of a script's map. A plain Canvas 2D view
// with pan (drag), zoom (wheel), fit (double-click or the Fit button) and click
// to select. It draws, bottom to top: grid dots at whole map units, the visible
// layers in the order the script sent them, the links, then the nodes. It never
// changes the graph. The Rule editor and Grammar tabs keep their own renderer.
//
// A node sits at its gx, gy props (gx right, gy up), at any value, not just
// whole numbers. One map unit is GRID_SPACING canvas units, as on the other tabs.
// ============================================================================

/** Node body radius and label size, in canvas units (they grow and shrink with zoom). */
const NODE_RADIUS = 11
const NODE_FONT = 9
/** Room either side of a label inside its pill, in canvas units. */
const PILL_PAD = 4
/** Labels longer than this many characters are cut. */
const LABEL_MAX = 10
/** Node labels show once a body is this many screen pixels high; link labels once zoom reaches this. */
const NODE_TEXT_MIN_PX = 6
const LINK_TEXT_MIN_ZOOM = 1.2
const LINK_FONT = 8
const LINK_COLOR = 'rgba(150,160,175,0.7)'
const LINK_TEXT_COLOR = 'rgba(190,198,210,0.9)'
/** Link width and arrow size, in screen pixels. */
const LINK_WIDTH_PX = 1.5
const ARROW_PX = 7
const SELECTED_COLOR = '#ffffff'
/** Grid dots: colour, radius in screen px, and the least screen gap that still draws them. */
const GRID_DOT_COLOR = 'rgba(150,160,175,0.45)'
const GRID_DOT_PX = 1.5
const GRID_DOT_MIN_GAP = 8
/** Heat: dot radius in screen px, the least screen gap between points that shows values as numbers, number size. */
const HEAT_DOT_PX = 3
const HEAT_TEXT_MIN_GAP = 36
const HEAT_FONT_PX = 11
/** How see-through heat squares and filled polygons are, so the map stays readable on top. */
const HEAT_CELL_ALPHA = 0.55
const POLYGON_ALPHA = 0.45
const LINE_COLOR = '#e9ecef'
const LINE_WIDTH_PX = 1.5
const POLYGON_STROKE_PX = 1
/** Zoom bounds, the margin a fit leaves (screen px), and how far a press may move and still count as a click. */
const ZOOM_MIN = 0.05
const ZOOM_MAX = 8
const FIT_MARGIN = 40
const CLICK_SLOP = 4
const WHEEL_ZOOM = 0.0015

/** Lets the Console's node links select a node on this canvas. */
export interface NodeSelector {
  selectNodeById(id: string): boolean
}

interface MapCanvasProps {
  app: AppState
  active: boolean
  /** The layers to draw, bottom first. Leave hidden ones out. */
  layers: MapLayer[]
  /** Draw a dot at every whole map unit, as a ruler. Default on. */
  gridDots?: boolean
  nodeStyle?: NodeStyleResolver
  /** Draw the node inspector into this element instead of over the canvas. */
  inspectorHost?: HTMLElement | null
  onSelector?: (selector: NodeSelector | null) => void
}

interface View {
  x: number
  y: number
  k: number
}

/** Where a map position draws, in canvas units. `0 -` avoids a -0. */
const toCanvas = (p: MapPoint) => ({ x: p.gx * GRID_SPACING, y: (0 - p.gy) * GRID_SPACING })

/** A node's map position, or null when it has no numeric gx and gy. */
function nodePoint(n: GNode): MapPoint | null {
  const { gx, gy } = n.props
  return typeof gx === 'number' && typeof gy === 'number' && Number.isFinite(gx) && Number.isFinite(gy)
    ? { gx, gy }
    : null
}

/** Dark text on a light fill, white on a dark one. */
function textOn(fill: string): string {
  if (!isHexColor(fill)) return '#111'
  const hex = fill.length === 4 ? [...fill.slice(1)].map((c) => c + c).join('') : fill.slice(1)
  const n = parseInt(hex, 16)
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return lum > 0.55 ? '#111' : '#fff'
}

const valueText = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v))
const numberText = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1))

interface Body {
  n: GNode
  x: number
  y: number
  r: number
  halfW: number
  fill: string
  stroke: string
  text: string | null
  textColor: string
  opacity: number
}

export function MapCanvas({
  app,
  active,
  layers,
  gridDots = true,
  nodeStyle,
  inspectorHost,
  onSelector,
}: MapCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const view = useRef<View>({ x: 0, y: 0, k: 1 })
  const fitted = useRef(false)
  const frame = useRef(0)
  const textWidths = useRef(new Map<string, number>())
  const [selected, setSelected] = useState<GNode | null>(null)

  // The draw and fit code reads the latest props through this ref, so the listeners set up once stay current.
  const latest = useRef({ layers, gridDots, nodeStyle, selected })
  latest.current = { layers, gridDots, nodeStyle, selected }

  const size = () => {
    const c = canvasRef.current
    return { w: c?.clientWidth ?? 0, h: c?.clientHeight ?? 0 }
  }

  /** Label width in canvas units at NODE_FONT, measured once per label. */
  const textWidth = (ctx: CanvasRenderingContext2D, text: string) => {
    let w = textWidths.current.get(text)
    if (w === undefined) {
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.font = `600 ${NODE_FONT}px ui-sans-serif, system-ui`
      w = ctx.measureText(text).width
      ctx.restore()
      textWidths.current.set(text, w)
    }
    return w
  }

  /** Where and how each placed node draws. */
  const bodies = (ctx: CanvasRenderingContext2D): Body[] => {
    const out: Body[] = []
    for (const n of app.engine.graph.nodes) {
      const p = nodePoint(n)
      if (!p) continue
      const st = latest.current.nodeStyle?.(n) ?? {}
      const r = st.radius ?? NODE_RADIUS
      const fill = st.fill ?? labelColor(n.label, app.settings.labelColors)
      const raw = st.text === null ? null : (st.text ?? n.label)
      const text = raw === null ? null : raw.length > LABEL_MAX ? raw.slice(0, LABEL_MAX - 1) + '…' : raw
      const halfW = text ? Math.max(r, textWidth(ctx, text) / 2 + PILL_PAD) : r
      const { x, y } = toCanvas(p)
      out.push({
        n,
        x,
        y,
        r,
        halfW,
        fill,
        stroke: st.stroke ?? (isHexColor(fill) ? darken(fill) : fill),
        text,
        textColor: st.textColor ?? textOn(fill),
        opacity: st.opacity ?? 1,
      })
    }
    return out
  }

  /** The topmost node under a screen point, or null. */
  const hit = (sx: number, sy: number): GNode | null => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return null
    const v = view.current
    const px = (sx - v.x) / v.k
    const py = (sy - v.y) / v.k
    const all = bodies(ctx)
    for (let i = all.length - 1; i >= 0; i--) {
      const b = all[i]
      const dx = Math.max(Math.abs(px - b.x) - (b.halfW - b.r), 0)
      const dy = py - b.y
      if (dx * dx + dy * dy <= b.r * b.r) return b.n
    }
    return null
  }

  /** Frame every node, or every layer point when there are no nodes. False when there is nothing to frame. */
  const fit = (): boolean => {
    const { w, h } = size()
    if (w === 0 || h === 0) return false
    const points: Array<{ x: number; y: number }> = []
    for (const n of app.engine.graph.nodes) {
      const p = nodePoint(n)
      if (p) points.push(toCanvas(p))
    }
    if (points.length === 0) {
      for (const l of latest.current.layers) {
        if (l.kind === 'heat') l.points.forEach((p) => points.push(toCanvas(p)))
        if (l.kind === 'lines') l.lines.forEach((s) => points.push(toCanvas(s.from), toCanvas(s.to)))
        if (l.kind === 'polygons') l.shapes.forEach((s) => s.points.forEach((p) => points.push(toCanvas(p))))
      }
    }
    if (points.length === 0) return false
    const xs = valueRange(points.map((p) => p.x))
    const ys = valueRange(points.map((p) => p.y))
    const bw = Math.max(xs.hi - xs.lo, GRID_SPACING)
    const bh = Math.max(ys.hi - ys.lo, GRID_SPACING)
    const k = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.min((w - 2 * FIT_MARGIN) / bw, (h - 2 * FIT_MARGIN) / bh)))
    view.current = { k, x: w / 2 - ((xs.lo + xs.hi) / 2) * k, y: h / 2 - ((ys.lo + ys.hi) / 2) * k }
    fitted.current = true
    return true
  }

  const drawGridDots = (ctx: CanvasRenderingContext2D) => {
    const v = view.current
    if (GRID_SPACING * v.k < GRID_DOT_MIN_GAP) return
    const { w, h } = size()
    const r = GRID_DOT_PX / v.k
    const dots = new Path2D()
    const x0 = Math.floor(-v.x / v.k / GRID_SPACING)
    const x1 = Math.ceil((w - v.x) / v.k / GRID_SPACING)
    const y0 = Math.floor(-v.y / v.k / GRID_SPACING)
    const y1 = Math.ceil((h - v.y) / v.k / GRID_SPACING)
    for (let i = x0; i <= x1; i++) {
      for (let j = y0; j <= y1; j++) {
        dots.moveTo(i * GRID_SPACING + r, j * GRID_SPACING)
        dots.arc(i * GRID_SPACING, j * GRID_SPACING, r, 0, Math.PI * 2)
      }
    }
    ctx.fillStyle = GRID_DOT_COLOR
    ctx.fill(dots)
  }

  const drawHeat = (ctx: CanvasRenderingContext2D, layer: Extract<MapLayer, { kind: 'heat' }>) => {
    const k = view.current.k
    const { lo, hi } = valueRange(layer.points.map((p) => p.value))
    const showText = (layer.cell ?? 1) * GRID_SPACING * k >= HEAT_TEXT_MIN_GAP
    const byColor = new Map<string, Path2D>()
    const labels: Array<{ x: number; y: number; text: string; color: string }> = []
    const half = ((layer.cell ?? 0) * GRID_SPACING) / 2
    const dot = HEAT_DOT_PX / k
    for (const p of layer.points) {
      const { x, y } = toCanvas(p)
      const color = heatColor(p.value, lo, hi)
      if (showText) labels.push({ x, y, text: numberText(p.value), color: layer.cell ? '#111' : color })
      if (!layer.cell && showText) continue
      let path = byColor.get(color)
      if (!path) byColor.set(color, (path = new Path2D()))
      if (layer.cell) path.rect(x - half, y - half, half * 2, half * 2)
      else {
        path.moveTo(x + dot, y)
        path.arc(x, y, dot, 0, Math.PI * 2)
      }
    }
    ctx.save()
    if (layer.cell) ctx.globalAlpha = HEAT_CELL_ALPHA
    for (const [color, path] of byColor) {
      ctx.fillStyle = color
      ctx.fill(path)
    }
    ctx.globalAlpha = 1
    ctx.font = `600 ${HEAT_FONT_PX / k}px ui-sans-serif, system-ui`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const l of labels) {
      ctx.fillStyle = l.color
      ctx.fillText(l.text, l.x, l.y)
    }
    ctx.restore()
  }

  const drawLines = (ctx: CanvasRenderingContext2D, layer: Extract<MapLayer, { kind: 'lines' }>) => {
    const path = new Path2D()
    for (const s of layer.lines) {
      const a = toCanvas(s.from)
      const b = toCanvas(s.to)
      path.moveTo(a.x, a.y)
      path.lineTo(b.x, b.y)
    }
    ctx.strokeStyle = layer.color ?? LINE_COLOR
    ctx.lineWidth = (layer.width ?? LINE_WIDTH_PX) / view.current.k
    ctx.stroke(path)
  }

  const drawPolygons = (ctx: CanvasRenderingContext2D, layer: Extract<MapLayer, { kind: 'polygons' }>) => {
    const values = layer.shapes.flatMap((s) => (s.value === undefined ? [] : [s.value]))
    const { lo, hi } = valueRange(values)
    ctx.save()
    for (const s of layer.shapes) {
      if (s.points.length < 3) continue
      const path = new Path2D()
      s.points.forEach((p, i) => {
        const { x, y } = toCanvas(p)
        if (i === 0) path.moveTo(x, y)
        else path.lineTo(x, y)
      })
      path.closePath()
      const fill = s.color ?? (s.value === undefined ? null : heatColor(s.value, lo, hi))
      if (fill) {
        ctx.globalAlpha = POLYGON_ALPHA
        ctx.fillStyle = fill
        ctx.fill(path)
        ctx.globalAlpha = 1
      }
      if (layer.stroke) {
        ctx.strokeStyle = layer.stroke
        ctx.lineWidth = POLYGON_STROKE_PX / view.current.k
        ctx.stroke(path)
      }
    }
    ctx.restore()
  }

  const drawLinks = (ctx: CanvasRenderingContext2D, all: Body[]) => {
    const k = view.current.k
    const byId = new Map(all.map((b) => [b.n.id, b]))
    const lines = new Path2D()
    const arrows = new Path2D()
    const labels: Array<{ x: number; y: number; text: string }> = []
    const arrow = ARROW_PX / k
    for (const e of app.engine.graph.edges) {
      const a = byId.get(e.source)
      const b = byId.get(e.target)
      if (!a || !b || a === b) continue
      lines.moveTo(a.x, a.y)
      lines.lineTo(b.x, b.y)
      if (e.label && k >= LINK_TEXT_MIN_ZOOM) labels.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, text: e.label })
      if (!e.directed) continue
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      if (len === 0) continue
      const ux = (b.x - a.x) / len
      const uy = (b.y - a.y) / len
      // Stop the tip at the edge of the target's pill (a box with round ends, close enough for an arrow).
      const reach = Math.min(ux === 0 ? Infinity : b.halfW / Math.abs(ux), uy === 0 ? Infinity : b.r / Math.abs(uy))
      const tx = b.x - ux * (reach + 1)
      const ty = b.y - uy * (reach + 1)
      arrows.moveTo(tx, ty)
      arrows.lineTo(tx - ux * arrow - uy * arrow * 0.5, ty - uy * arrow + ux * arrow * 0.5)
      arrows.lineTo(tx - ux * arrow + uy * arrow * 0.5, ty - uy * arrow - ux * arrow * 0.5)
      arrows.closePath()
    }
    ctx.strokeStyle = LINK_COLOR
    ctx.lineWidth = LINK_WIDTH_PX / k
    ctx.stroke(lines)
    ctx.fillStyle = LINK_COLOR
    ctx.fill(arrows)
    if (labels.length === 0) return
    ctx.save()
    ctx.font = `500 ${LINK_FONT}px ui-sans-serif, system-ui`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = LINK_TEXT_COLOR
    for (const l of labels) ctx.fillText(l.text, l.x, l.y)
    ctx.restore()
  }

  const drawNodes = (ctx: CanvasRenderingContext2D, all: Body[]) => {
    const k = view.current.k
    const chosen = latest.current.selected?.id
    ctx.save()
    ctx.font = `600 ${NODE_FONT}px ui-sans-serif, system-ui`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const b of all) {
      ctx.globalAlpha = b.opacity
      ctx.beginPath()
      ctx.roundRect(b.x - b.halfW, b.y - b.r, b.halfW * 2, b.r * 2, b.r)
      ctx.fillStyle = b.fill
      ctx.fill()
      const isChosen = b.n.id === chosen
      ctx.strokeStyle = isChosen ? SELECTED_COLOR : b.stroke
      ctx.lineWidth = (isChosen ? 2.5 : 1.5) / Math.min(k, 1)
      ctx.stroke()
      if (b.text && b.r * 2 * k >= NODE_TEXT_MIN_PX) {
        ctx.fillStyle = b.textColor
        ctx.fillText(b.text, b.x, b.y + 0.5)
      }
    }
    ctx.restore()
  }

  const draw = () => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const { w, h } = size()
    if (w === 0 || h === 0) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const v = view.current
    ctx.setTransform(dpr * v.k, 0, 0, dpr * v.k, dpr * v.x, dpr * v.y)
    if (latest.current.gridDots) drawGridDots(ctx)
    for (const layer of latest.current.layers) {
      if (layer.kind === 'heat') drawHeat(ctx, layer)
      else if (layer.kind === 'lines') drawLines(ctx, layer)
      else drawPolygons(ctx, layer)
    }
    const all = bodies(ctx)
    drawLinks(ctx, all)
    drawNodes(ctx, all)
  }

  // Listeners set up once call the latest draw and fit through these refs.
  const drawRef = useRef(draw)
  drawRef.current = draw
  const fitRef = useRef(fit)
  fitRef.current = fit
  const hitRef = useRef(hit)
  hitRef.current = hit
  const requestDraw = () => {
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      drawRef.current()
    })
  }

  // Redraw on resize; frame the map the first time the canvas has a size and something to show.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ro = new ResizeObserver(() => {
      if (!fitted.current) fitRef.current()
      requestDraw()
    })
    ro.observe(canvas)
    return () => {
      ro.disconnect()
      cancelAnimationFrame(frame.current)
      frame.current = 0
    }
  }, [])

  // A new run: keep the selection on the same id when the new map has it, and redraw. 'recenter' frames the map.
  useEffect(() => {
    const offGraph = app.on('graph', () => {
      setSelected((s) => (s ? (app.engine.graph.nodes.find((n) => n.id === s.id) ?? null) : null))
      if (!fitted.current) fitRef.current()
      requestDraw()
    })
    const offRecenter = app.on('recenter', () => {
      fitRef.current()
      requestDraw()
    })
    return () => {
      offGraph()
      offRecenter()
    }
  }, [app])

  useEffect(() => {
    if (active && !fitted.current) fitRef.current()
    requestDraw()
  }, [active, layers, gridDots, nodeStyle, selected])

  // Pan, zoom and click.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let press: { sx: number; sy: number; vx: number; vy: number; moved: boolean } | null = null
    const local = (e: MouseEvent) => {
      const r = canvas.getBoundingClientRect()
      return { sx: e.clientX - r.left, sy: e.clientY - r.top }
    }
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return
      const { sx, sy } = local(e)
      press = { sx, sy, vx: view.current.x, vy: view.current.y, moved: false }
      canvas.setPointerCapture(e.pointerId)
    }
    const move = (e: PointerEvent) => {
      if (!press) return
      const { sx, sy } = local(e)
      if (Math.hypot(sx - press.sx, sy - press.sy) > CLICK_SLOP) press.moved = true
      if (!press.moved) return
      view.current = { ...view.current, x: press.vx + sx - press.sx, y: press.vy + sy - press.sy }
      requestDraw()
    }
    const up = (e: PointerEvent) => {
      if (!press) return
      const wasClick = !press.moved
      press = null
      canvas.releasePointerCapture(e.pointerId)
      if (!wasClick) return
      const { sx, sy } = local(e)
      setSelected(hitRef.current(sx, sy))
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const { sx, sy } = local(e)
      const v = view.current
      const k = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.k * Math.exp(-e.deltaY * WHEEL_ZOOM)))
      view.current = { k, x: sx - ((sx - v.x) / v.k) * k, y: sy - ((sy - v.y) / v.k) * k }
      requestDraw()
    }
    const dbl = () => {
      fitRef.current()
      requestDraw()
    }
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('wheel', wheel, { passive: false })
    canvas.addEventListener('dblclick', dbl)
    return () => {
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('wheel', wheel)
      canvas.removeEventListener('dblclick', dbl)
    }
  }, [])

  // Console node links: select the node and centre the view on it, keeping the zoom.
  useEffect(() => {
    onSelector?.({
      selectNodeById: (id) => {
        const n = app.engine.graph.nodes.find((m) => m.id === id)
        if (!n) return false
        setSelected(n)
        const p = nodePoint(n)
        const { w, h } = size()
        if (p) {
          const c = toCanvas(p)
          const k = view.current.k
          view.current = { k, x: w / 2 - c.x * k, y: h / 2 - c.y * k }
          requestDraw()
        }
        return true
      },
    })
    return () => onSelector?.(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app])

  const inspector = selected ? (
    <div className="node-inspector">
      <div className="ni-title">Node</div>
      <div className="pred-row">
        <span className="prop-key">label</span>
        <code className="ni-readonly">{selected.label}</code>
      </div>
      <div className="pred-row">
        <span className="prop-key">id</span>
        <code className="ni-readonly">{selected.id}</code>
      </div>
      <div className="ni-props">
        {Object.entries(selected.props)
          .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }))
          .map(([key, v]) => (
            <div className="pred-row" key={key}>
              <span className="prop-key">{key}</span>
              <code className="ni-readonly">{valueText(v)}</code>
            </div>
          ))}
      </div>
    </div>
  ) : null

  return (
    <div className="graph-view">
      <canvas ref={canvasRef} className="graph-canvas" />
      <button
        className="small map-fit"
        title="Frame the whole map (or double-click the map)"
        onClick={() => {
          fit()
          requestDraw()
        }}
      >
        Fit
      </button>
      {inspector &&
        (inspectorHost ? createPortal(inspector, inspectorHost) : <div className="graph-overlay">{inspector}</div>)}
    </div>
  )
}
