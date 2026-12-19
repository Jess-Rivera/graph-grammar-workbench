import { useEffect, useReducer, useRef, useState } from 'react'
import { GripHorizontal, Maximize2, Minus, Plus, X } from 'lucide-react'
import type { Rule } from 'graph-grammar'
import { useAppEvent } from '../../AppContext.tsx'
import {
  ensureLayout,
  ruleExtent,
  hostLabels,
  syncMorphism,
  nodesOf,
  edgesOf,
  panelGeom,
  viewSize,
  type Sel,
} from './model.ts'
import { EditorToolbar } from './EditorToolbar.tsx'
import { EditorCanvas, HEADER_H, BAR_H } from './EditorCanvas.tsx'
import { Inspector } from './Inspector.tsx'
import { RuleTitle, RuleParams } from './RuleHeader.tsx'
import { NodeHighlightContext } from './nodeHighlight.ts'
import { convertRuleToText, ensureNames } from '../../ruleText.ts'
import { findLeftovers } from '../../leftovers.ts'
import { toRoman } from '../../links.ts'

// The inspector floats over the canvas and docks opposite the panel being
// edited. Drag its top bar to move it out of the way for now: the next
// selection docks it again. Drag its corner to resize it; the size sticks
// across sessions. Double-click the bar to re-dock and fit the content.
const INSPECTOR_SIZE_KEY = 'gg.inspectorSize'
const INSPECTOR_MIN_WIDTH = 240
const INSPECTOR_MIN_HEIGHT = 120

/** Gap between rules laid side by side, and the room a rule's bar and header take above its panels. */
const GAP = 24
/** How many rules wide a decision set is laid out. */
const COLS = 3
const TOP = HEADER_H + BAR_H + 10
/** One colour per linked set, in the order the sets were made. */
const LINK_COLORS = ['#7b5dcd', '#e0803a', '#2fb5a0', '#d94f8a', '#5a9de0', '#a8b83a', '#d9534f', '#8e8e9a']
const MIN_K = 0.1
const MAX_K = 2
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

type Box = { x: number; y: number }
type Size = { w: number; h: number | null }
interface View {
  k: number
  x: number
  y: number
}

function loadJson<T>(key: string, ok: (v: any) => boolean): T | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null')
    return v && ok(v) ? (v as T) : null
  } catch {
    return null
  }
}
function saveJson(key: string, v: unknown) {
  if (v === null) localStorage.removeItem(key)
  else localStorage.setItem(key, JSON.stringify(v))
}

/** Total height of a rule on the canvas, bar and header included. */
const sheetHeight = (rule: Rule) => TOP + viewSize(rule).h

type Rect = { x: number; y: number; w: number; h: number }

/**
 * The box a rule really takes on the canvas when its card sits at `at`: its panels
 * and text boxes as they are now (the LHS can widen to the left, the RHS and NACs
 * to the right, the text boxes downward), plus the bar and header above.
 */
function cardBox(rule: Rule, at: { x: number; y: number }): Rect {
  const e = ruleExtent(rule)
  return { x: at.x + e.x0, y: at.y, w: e.x1 - e.x0, h: Math.max(sheetHeight(rule), TOP + e.bottom) }
}

/** View x that puts a lone rule's real left edge (its LHS can widen left of 0) in view, 24 px in. */
const loneViewX = (rule: Rule, k: number) => 24 - Math.min(0, ruleExtent(rule).x0) * k

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w + GAP && a.x + a.w + GAP > b.x && a.y < b.y + b.h && a.y + a.h > b.y

/**
 * The rule authoring view: one infinite canvas holding every open rule. A rule is
 * a set of objects on that canvas: a bar and title / toolbar above, the LHS and
 * RHS panels (plus NACs) in the middle, and their text boxes below. Drag empty
 * space to pan, wheel to zoom, drag a rule's bar to move it. A plain click in the
 * rule list shows just that rule; Ctrl+click adds it beside the others; the
 * "Linked" button opens a whole decision set at once.
 */
export function RuleEditor() {
  // re-render when the open set or the active rule changes
  const app = useAppEvent('selectRule')
  const open = app.openRules
  const active = app.activeRule
  const hostRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const [view, setView] = useState<View>({ k: 1, x: 24, y: 24 })
  const viewRef = useRef(view)
  viewRef.current = view
  // bump to re-render after a structural edit (positions, labels, topology)
  const [, tick] = useReducer((x: number) => x + 1, 0)

  // Default the new-node brush to a real label from the example graph.
  const [brush, setBrush] = useState(() => hostLabels(app)[0] ?? 'A')
  // Map rules use undirected links, so new edges start undirected.
  const [newEdgeDirected, setNewEdgeDirected] = useState(false)
  // what is selected in each open rule
  const [sels, setSels] = useState<Record<string, Sel>>({})
  const sel: Sel = (active && sels[active.id]) || null
  const setSelFor = (id: string, s: Sel) => {
    setSels((all) => ({ ...all, [id]: s }))
    app.focusRule(id)
  }
  // the rule-level inspector (Set globals), shown while nothing is selected
  const [ruleInspector, setRuleInspector] = useState(false)
  useEffect(() => {
    if (sel) setRuleInspector(false)
  }, [sel])
  // the node an inspector control points at (hover / focus), highlighted on the canvas
  const [highlightId, setHighlightId] = useState<string | null>(null)
  // inspector position (null = auto-dock) and size (null = fit the content).
  // A dragged position only lasts until the next selection.
  const [inspectorPos, setInspectorPos] = useState<Box | null>(null)
  useEffect(() => {
    setInspectorPos(null)
  }, [sel, ruleInspector, active?.id])
  const [inspectorSize, setInspectorSize] = useState<Size | null>(() => {
    const saved = loadJson<Size>(INSPECTOR_SIZE_KEY, (v) => v.w > 0)
    if (saved) return saved
    // carry over a width saved by the old edge-drag resize
    const oldWidth = Number(localStorage.getItem('gg.inspectorWidth'))
    return oldWidth > 0 ? { w: oldWidth, h: null } : null
  })
  // drop a position saved by the earlier version, which remembered it
  useEffect(() => localStorage.removeItem('gg.inspectorPos'), [])
  useEffect(() => {
    saveJson(INSPECTOR_SIZE_KEY, inspectorSize)
    localStorage.removeItem('gg.inspectorWidth')
  }, [inspectorSize])
  const inspectorRef = useRef<HTMLDivElement>(null)

  // Opening a rule names its nodes and moves its older panels (predicates,
  // relations, Set properties, Set globals) into the two text boxes, once.
  const key = open.map((r) => r.id).join(',')
  useEffect(() => {
    for (const rule of open) {
      const named = ensureNames(rule)
      const moved = convertRuleToText(rule)
      if (named || moved) app.touchRules(moved ? 'Move rule logic into the text boxes' : 'Name nodes')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  /** Zoom and pan so every open rule is in view. */
  const fit = () => {
    const host = hostRef.current
    if (!host) return
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (const r of app.openRules) {
      const p = app.cardPos[r.id]
      if (!p) continue
      const b = cardBox(r, p)
      x0 = Math.min(x0, b.x)
      y0 = Math.min(y0, b.y)
      x1 = Math.max(x1, b.x + b.w)
      y1 = Math.max(y1, b.y + b.h)
    }
    if (x0 === Infinity) return
    const pad = 24
    const k = clamp(
      Math.min((host.clientWidth - pad * 2) / (x1 - x0), (host.clientHeight - pad * 2) / (y1 - y0)),
      MIN_K,
      1,
    )
    setView({
      k,
      x: (host.clientWidth - (x1 - x0) * k) / 2 - x0 * k,
      y: (host.clientHeight - (y1 - y0) * k) / 2 - y0 * k,
    })
  }

  // Cards placed by the last open. A card's text boxes are only measured once it
  // renders, so its real width (an LHS that widens left, a long text line) can grow
  // after it was placed; until the user moves a card, push fresh cards clear again.
  const fresh = useRef(new Set<string>())
  const freshTimer = useRef(0)
  const markFresh = (ids: string[]) => {
    ids.forEach((id) => fresh.current.add(id))
    window.clearTimeout(freshTimer.current)
    freshTimer.current = window.setTimeout(() => fresh.current.clear(), 1500)
  }
  /** Move each fresh card right until it overlaps no other card. True when one moved. */
  const settleFresh = (): boolean => {
    if (!fresh.current.size) return false
    let moved = false
    for (const id of fresh.current) {
      const r = app.openRules.find((x) => x.id === id)
      const at = r && app.cardPos[id]
      if (!r || !at) continue
      const others = app.openRules
        .filter((x) => x.id !== id && app.cardPos[x.id])
        .map((x) => cardBox(x, app.cardPos[x.id]))
      let box = cardBox(r, at)
      for (let guard = 0; guard < 50; guard++) {
        const hit = others.find((o) => overlaps(box, o))
        if (!hit) break
        const dx = hit.x + hit.w + GAP - box.x
        app.cardPos[id] = { x: app.cardPos[id].x + dx, y: app.cardPos[id].y }
        box = cardBox(r, app.cardPos[id])
        moved = true
      }
    }
    return moved
  }

  // Give each newly opened rule a spot to the right of the others.
  useEffect(() => {
    if (open.length === 1) {
      // a rule on its own always opens at the origin, with its left edge in view
      app.gather = null
      app.cardPos[open[0].id] = { x: 0, y: 0 }
      fresh.current.clear()
      markFresh([open[0].id])
      setView({ k: 1, x: loneViewX(open[0], 1), y: 24 })
      tick()
      return
    }
    if (app.gather) {
      // A decision set: lay its rules out in a grid, 3 wide, starting where the
      // rule it was opened from sits, then push every other rule clear of it.
      const set = app.gather.map((id) => open.find((r) => r.id === id)).filter((r): r is Rule => !!r)
      app.gather = null
      const origin = app.cardPos[set[0]?.id] ?? { x: 0, y: 0 }
      // the set's left edge is where the first rule's real left edge is now
      const left = set[0] ? cardBox(set[0], origin).x : origin.x
      const colW: number[] = []
      const rowH: number[] = []
      set.forEach((r, i) => {
        const b = cardBox(r, { x: 0, y: 0 })
        colW[i % COLS] = Math.max(colW[i % COLS] ?? 0, b.w)
        rowH[Math.floor(i / COLS)] = Math.max(rowH[Math.floor(i / COLS)] ?? 0, b.h)
      })
      const sum = (a: number[], n: number) => a.slice(0, n).reduce((t, v) => t + v + GAP, 0)
      for (const [i, r] of set.entries()) {
        // put each rule's real left edge at its column's edge
        const x0 = ruleExtent(r).x0
        app.cardPos[r.id] = { x: left + sum(colW, i % COLS) - x0, y: origin.y + sum(rowH, Math.floor(i / COLS)) }
      }
      const box = { x: left, y: origin.y, w: sum(colW, colW.length) - GAP, h: sum(rowH, rowH.length) - GAP }
      const inSet = new Set(set.map((r) => r.id))
      const moved: Rect[] = [box]
      const others = open.filter((r) => !inSet.has(r.id) && app.cardPos[r.id])
      others.sort((a, b) => app.cardPos[a.id].x - app.cardPos[b.id].x)
      for (const r of others) {
        const p = app.cardPos[r.id]
        let b = cardBox(r, p)
        for (let guard = 0; guard < 50; guard++) {
          const hit = moved.find((m) => overlaps(b, m))
          if (!hit) break
          b = { ...b, x: hit.x + hit.w + GAP }
        }
        app.cardPos[r.id] = { x: p.x + (b.x - cardBox(r, p).x), y: p.y }
        moved.push(b)
      }
      markFresh(set.map((r) => r.id))
      tick()
      requestAnimationFrame(() => {
        if (settleFresh()) tick()
        fit()
      })
      return
    }
    // Newly opened rules go beside the rule they were opened from, in the first
    // free spot to its right, so a decision set fills the area around it.
    // Positions here are real edges (cardBox), so a wide rule is never overlapped.
    const rects = () => open.filter((r) => app.cardPos[r.id]).map((r) => cardBox(r, app.cardPos[r.id]))
    const anchor = open.find((r) => r.id === app.placeNextTo && app.cardPos[r.id])
    const placedNow: string[] = []
    for (const r of open) {
      if (app.cardPos[r.id]) continue
      const own = cardBox(r, { x: 0, y: 0 }) // own.x is how far its left edge sits from its card x
      const w = own.w
      const h = own.h
      const placed = rects()
      let x = Math.max(-GAP, ...placed.map((p) => p.x + p.w)) + GAP
      let y = 0
      if (anchor) {
        // the row the anchor sits in: add to its right, or wrap to a new row below at 3 wide
        const ay = app.cardPos[anchor.id].y
        const row = placed.filter((p) => Math.abs(p.y - ay) < 1)
        if (row.length < COLS) {
          x = Math.max(...row.map((p) => p.x + p.w)) + GAP
          y = ay
        } else {
          x = Math.min(...row.map((p) => p.x))
          y = ay + Math.max(...row.map((p) => p.h)) + GAP
        }
      }
      for (let guard = 0; guard < 50; guard++) {
        const hit = placed.find((p) => overlaps({ x, y, w, h }, p))
        if (!hit) break
        x = hit.x + hit.w + GAP
      }
      // x is the left edge the rule should have; its card x is that minus its own offset
      app.cardPos[r.id] = { x: x - own.x, y }
      placedNow.push(r.id)
    }
    if (placedNow.length > 0) {
      markFresh(placedNow)
      tick()
      requestAnimationFrame(() => {
        if (settleFresh()) tick()
        fit()
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, app.gatherTick])

  // wheel zooms around the pointer (native listener so the page does not scroll)
  const hasRules = open.length > 0
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = svg.getBoundingClientRect()
      const px = e.clientX - r.left
      const py = e.clientY - r.top
      const v = viewRef.current
      const k = clamp(v.k * Math.pow(1.0015, -e.deltaY), MIN_K, MAX_K)
      setView({ k, x: px - ((px - v.x) / v.k) * k, y: py - ((py - v.y) / v.k) * k })
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [hasRules])

  const zoomBy = (factor: number) => {
    const host = hostRef.current
    if (!host) return
    const v = viewRef.current
    const px = host.clientWidth / 2
    const py = host.clientHeight / 2
    const k = clamp(v.k * factor, MIN_K, MAX_K)
    setView({ k, x: px - ((px - v.x) / v.k) * k, y: py - ((py - v.y) / v.k) * k })
  }

  /** Follow the pointer until it is released, calling `move` with how far it went in screen pixels. */
  const trackDrag = (e: React.PointerEvent, move: (dx: number, dy: number) => void) => {
    e.preventDefault()
    const sx = e.clientX
    const sy = e.clientY
    const onMove = (ev: PointerEvent) => move(ev.clientX - sx, ev.clientY - sy)
    const up = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', up)
  }

  const startPan = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    fresh.current.clear() // the user moves the view by hand from here
    const v0 = viewRef.current
    trackDrag(e, (dx, dy) => setView({ k: v0.k, x: v0.x + dx, y: v0.y + dy }))
  }

  const startRuleMove = (e: React.PointerEvent, id: string) => {
    if (e.button !== 0 || (e.target as Element).closest('button')) return
    app.focusRule(id)
    fresh.current.clear() // the user places cards by hand from here
    const p0 = app.cardPos[id] ?? { x: 0, y: 0 }
    const k = viewRef.current.k
    trackDrag(e, (dx, dy) => {
      app.cardPos[id] = { x: Math.round(p0.x + dx / k), y: Math.round(p0.y + dy / k) }
      tick()
    })
  }

  // frames around linked rules follow the rule as its panels and text boxes grow
  const extents = useRef(new Map<string, string>())
  const onLayout = (rule: Rule) => {
    const e = ruleExtent(rule)
    const sig = [e.x0, e.x1, e.bottom].join()
    if (extents.current.get(rule.id) === sig) return
    extents.current.set(rule.id, sig)
    settleFresh()
    // a lone rule just opened: its LHS may have widened left once its text was measured
    if (app.openRules.length === 1 && fresh.current.has(rule.id)) {
      setView((v) => ({ ...v, x: loneViewX(rule, v.k) }))
    }
    tick()
  }

  const commit = () => {
    app.touchRules()
    tick()
  }

  const deleteSelection = (rule: Rule) => {
    const s = sels[rule.id]
    if (!s) return
    if (s.kind === 'node') {
      const arr = nodesOf(rule, s.panel)
      const i = arr.findIndex((n) => n.id === s.id)
      if (i >= 0) arr.splice(i, 1)
      const edges = edgesOf(rule, s.panel)
      for (let k = edges.length - 1; k >= 0; k--) {
        if (edges[k].source === s.id || edges[k].target === s.id) edges.splice(k, 1)
      }
      if (s.panel === 'lhs') for (const n of rule.rhs.nodes) if (n.mapFrom === s.id) n.mapFrom = null
      syncMorphism(rule)
    } else if (s.kind === 'edge') {
      const edges = edgesOf(rule, s.panel)
      const i = edges.findIndex((e) => e.id === s.id)
      if (i >= 0) edges.splice(i, 1)
    } else if (s.kind === 'map') {
      const n = rule.rhs.nodes.find((x) => x.id === s.rhsNodeId)
      if (n) n.mapFrom = null
      syncMorphism(rule)
    }
    setSelFor(rule.id, null)
    commit()
  }

  // Drag the top bar to move the inspector, kept inside the editor area.
  const startInspectorMove = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return
    const el = inspectorRef.current
    const body = el?.parentElement
    if (!el || !body) return
    const start = { x: el.offsetLeft, y: el.offsetTop }
    trackDrag(e, (dx, dy) => {
      const maxX = Math.max(0, body.clientWidth - 60)
      const maxY = Math.max(0, body.clientHeight - 30)
      setInspectorPos({
        x: Math.round(Math.max(0, Math.min(maxX, start.x + dx))),
        y: Math.round(Math.max(0, Math.min(maxY, start.y + dy))),
      })
    })
  }

  // Drag the bottom-right corner to resize it.
  const startInspectorResize = (e: React.PointerEvent) => {
    const el = inspectorRef.current
    if (!el) return
    const r = { width: el.offsetWidth, height: el.offsetHeight }
    trackDrag(e, (dx, dy) =>
      setInspectorSize({
        w: Math.round(Math.max(INSPECTOR_MIN_WIDTH, r.width + dx)),
        h: Math.round(Math.max(INSPECTOR_MIN_HEIGHT, r.height + dy)),
      }),
    )
  }

  if (open.length === 0 || !active) {
    return (
      <div className="rule-editor">
        <div className="empty-hint">No rule selected. Create one with “+ New rule”.</div>
      </div>
    )
  }

  // Dock the inspector opposite the panel being edited, judged by where that
  // panel is on screen: a panel on the left half gets a right-docked inspector.
  let dockSide: 'left' | 'right' = 'left'
  if (sel && sel.kind !== 'map') {
    const g = panelGeom(active, sel.panel)
    const at = app.cardPos[active.id] ?? { x: 0, y: 0 }
    const screenX = view.x + (at.x + g.x0 + g.w / 2) * view.k
    const width = hostRef.current?.clientWidth ?? 0
    dockSide = screenX >= width / 2 ? 'left' : 'right'
  }

  return (
    <NodeHighlightContext.Provider value={{ id: highlightId, set: setHighlightId }}>
      <div className="rule-editor">
        <EditorToolbar
          rule={active}
          brush={brush}
          setBrush={setBrush}
          newEdgeDirected={newEdgeDirected}
          setNewEdgeDirected={setNewEdgeDirected}
        />
        <div className="editor-body">
          <div className="ec-host" ref={hostRef}>
            <svg ref={svgRef} className="rule-svg" onPointerDown={startPan}>
              <defs>
                <marker
                  id="arrow"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="8.5"
                  markerHeight="8.5"
                  orient="auto-start-reverse"
                >
                  <path d="M0,0 L10,5 L0,10 z" fill="#a8a8a8" />
                </marker>
                <marker
                  id="arrow-sel"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="9"
                  markerHeight="9"
                  orient="auto-start-reverse"
                >
                  <path d="M0,0 L10,5 L0,10 z" fill="#7b5dcd" />
                </marker>
              </defs>
              <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
                {/* a dashed frame around each linked rule, the same for every rule in a set */}
                {open.map((r) => {
                  const at = app.cardPos[r.id]
                  if (r.link === undefined || !at) return null
                  const e = ruleExtent(r)
                  const x0 = at.x + e.x0 - 10
                  const y0 = at.y + 8
                  const w = e.x1 - e.x0 + 20
                  const h = TOP + e.bottom - 8 + 10
                  const color = LINK_COLORS[(r.link - 1) % LINK_COLORS.length]
                  return (
                    <g key={'link-' + r.id} className="link-frame" pointerEvents="none" style={{ color }}>
                      <rect x={x0} y={y0} width={w} height={h} rx={14} />
                      <text x={x0 + 12} y={y0 - 5}>
                        Linked {toRoman(r.link)}
                      </text>
                    </g>
                  )
                })}
                {open.map((rule) => {
                  ensureLayout(rule)
                  // New nodes and relabels get their names as you draw.
                  ensureNames(rule)
                  const at = app.cardPos[rule.id] ?? { x: 0, y: 0 }
                  const isActive = rule.id === active.id
                  const leftovers = findLeftovers(rule)
                  return (
                    <g key={rule.id} transform={`translate(${at.x} ${at.y + TOP})`}>
                      <EditorCanvas
                        rule={rule}
                        sel={sels[rule.id] ?? null}
                        setSel={(s) => setSelFor(rule.id, s)}
                        brush={brush}
                        newEdgeDirected={newEdgeDirected}
                        commit={commit}
                        onDelete={() => deleteSelection(rule)}
                        active={isActive}
                        onGrip={(e) => startRuleMove(e, rule.id)}
                        onPan={startPan}
                        onLayout={() => onLayout(rule)}
                        onClose={open.length > 1 ? () => app.closeRule(rule.id) : undefined}
                        title={<RuleTitle key={rule.id} rule={rule} />}
                        header={<RuleParams key={rule.id} rule={rule} />}
                        cornerExtra={
                          !(sels[rule.id] ?? null) &&
                          !(isActive && ruleInspector) &&
                          leftovers.length > 0 && (
                            <button
                              className="ec-add-nac"
                              title="Parts of this rule the engine ignores"
                              onClick={() => {
                                app.focusRule(rule.id)
                                setRuleInspector(true)
                              }}
                            >
                              Leftovers ({leftovers.length})
                            </button>
                          )
                        }
                      />
                    </g>
                  )
                })}
              </g>
            </svg>
            <div className="ec-zoom">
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
          {(sel || ruleInspector) && (
            // Dock the inspector on the OPPOSITE side of the element being edited so
            // it doesn't cover (and block clicks on) the panel you're working in.
            <div
              ref={inspectorRef}
              className={'editor-inspector ' + (inspectorPos ? 'placed' : dockSide)}
              style={{
                ...(inspectorPos ? { left: inspectorPos.x, top: inspectorPos.y } : {}),
                width: inspectorSize?.w ?? 'max-content',
                height: inspectorSize?.h ?? undefined,
                minWidth: INSPECTOR_MIN_WIDTH,
              }}
            >
              <div
                className="ei-head"
                title="Drag to move. Double-click to dock it again and fit the content."
                onPointerDown={startInspectorMove}
                onDoubleClick={() => {
                  setInspectorPos(null)
                  setInspectorSize(null)
                }}
              >
                <GripHorizontal size={14} className="ei-grip" />
                <button
                  className="icon-btn"
                  title="Close (deselect)"
                  onClick={() => {
                    setSelFor(active.id, null)
                    setRuleInspector(false)
                  }}
                >
                  <X size={15} />
                </button>
              </div>
              <div className="ei-body">
                <Inspector
                  key={
                    active.id +
                    (!sel
                      ? 'rule'
                      : sel.kind === 'map'
                        ? 'map-' + sel.rhsNodeId
                        : sel.kind + '-' + sel.panel + '-' + sel.id)
                  }
                  rule={active}
                  sel={sel}
                  commit={commit}
                  onDelete={() => deleteSelection(active)}
                />
              </div>
              <div
                className="ei-resize"
                title="Drag to resize. Double-click the top bar to fit the content again."
                onPointerDown={startInspectorResize}
              />
            </div>
          )}
        </div>
      </div>
    </NodeHighlightContext.Provider>
  )
}
