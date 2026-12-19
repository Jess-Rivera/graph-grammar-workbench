import type { Rule, PropExpr, PatternNode, PatternEdge, RhsNode, RhsEdge } from 'graph-grammar'
import type { AppState } from '../../state.ts'

// Shared, framework-agnostic bits for the rule editor: panel geometry, the
// selection model, and a couple of pure helpers.

/**
 * Labels available to author against: those present in the example/start graph,
 * any that exist in the current (possibly run-evolved) host graph, plus the
 * given rule's own labels. Sorted & de-duped. Offering these as a dropdown lets
 * rules be built from real labels instead of error-prone free typing.
 */
export function hostLabels(app: AppState, rule?: Rule): string[] {
  const set = new Set<string>()
  for (const n of app.grammar.start.nodes) set.add(n.label)
  for (const [label, bucket] of app.engine.index.byLabel) if (bucket.size) set.add(label)
  // every rule's labels, not just the open one (the given rule is kept for older callers)
  const rules = rule && !app.grammar.rules.includes(rule) ? [...app.grammar.rules, rule] : app.grammar.rules
  for (const r of rules) {
    for (const n of r.lhs.nodes) set.add(n.label)
    for (const n of r.rhs.nodes) set.add(n.label)
    for (const nac of r.nac ?? []) for (const n of nac.nodes) set.add(n.label)
  }
  set.delete('')
  set.delete('*')
  return [...set].sort((a, b) => a.localeCompare(b))
}

// ---------------------------------------------------------------------------
// Panels. The editor shows the LHS and RHS side-by-side, plus one panel per NAC
// (Negative Application Condition) in a row below. A panel id is "lhs", "rhs",
// or "nac:<index>". NAC panels are "pattern" panels like the LHS , their nodes
// are PatternNodes (label / wildcard / predicates), their edges PatternEdges ,
// but they never participate in the morphism (the engine matches each NAC
// independently and blocks the rule if it's found).
// ---------------------------------------------------------------------------
export type PanelId = 'lhs' | 'rhs' | `nac:${number}`

export const isNac = (p: PanelId): p is `nac:${number}` => p.startsWith('nac:')
export const nacIndex = (p: PanelId): number => Number(p.slice(4))
export const nacId = (i: number): PanelId => `nac:${i}`
/** Pattern panels (LHS + NACs) match the host; the RHS describes the result. */
export const isPattern = (p: PanelId): boolean => p === 'lhs' || isNac(p)

export const R = 22

/** Spacing of the snap-to-grid in the LHS / RHS / NAC panels, in panel units. */
export const GRID = 22

/** Round a panel coordinate to the grid. */
export const snapToGrid = (v: number): number => Math.round(v / GRID) * GRID

const LHS_GEOM = { x0: 12, y0: 50, w: 470, h: 470, title: 'LHS · Match pattern' }
const RHS_GEOM = { x0: 558, y0: 50, w: 470, h: 470, title: 'RHS · Result' }
// NAC panels sit in a row beneath the LHS/RHS row and its text boxes.
const NAC_X0 = 12
const NAC_W = 340
const NAC_H = 300
const NAC_GAP = 28
const BASE_W = 1040
// Each panel has its text box (checks or changes) right under it. A box grows
// with its lines; the NAC row moves down to stay below the taller LHS/RHS box.
const TEXT_GAP = 10
/** A box's height before it is measured. The view size uses it, so typing never rescales the view. */
const TEXT_MIN_H = 150
const NAC_ROW_GAP = 56

interface TextSize {
  h: number
  /** Width the longest line needs. */
  need: number
}
const textSizes = new WeakMap<Rule, Map<PanelId, TextSize>>()

/** Record a text box's measured size. True when it changed (the layout needs a redraw). */
export function setTextSize(rule: Rule, panel: PanelId, size: TextSize): boolean {
  let m = textSizes.get(rule)
  if (!m) textSizes.set(rule, (m = new Map()))
  const old = m.get(panel)
  if (old && old.h === size.h && old.need === size.need) return false
  m.set(panel, size)
  return true
}

export function textHeight(rule: Rule, panel: PanelId): number {
  return textSizes.get(rule)?.get(panel)?.h ?? TEXT_MIN_H
}

/** Where a panel's text box sits: under the panel, as wide as it. */
export function textBoxGeom(rule: Rule, panel: PanelId): { x: number; y: number; w: number } {
  const g = panelGeom(rule, panel)
  return { x: g.x0, y: g.y0 + g.h + TEXT_GAP, w: g.w }
}

/** The box around all of a rule's panels and their text boxes, in the rule's own coordinates. */
export function ruleExtent(rule: Rule): { x0: number; x1: number; bottom: number } {
  let x0 = Infinity
  let x1 = -Infinity
  let bottom = 0
  for (const id of panelIds(rule)) {
    const g = panelGeom(rule, id)
    x0 = Math.min(x0, g.x0)
    x1 = Math.max(x1, g.x0 + g.w)
    bottom = Math.max(bottom, textBoxGeom(rule, id).y + textHeight(rule, id))
  }
  return { x0, x1, bottom }
}

export interface PanelGeom {
  /** The frame: left, top, width, height. */
  x0: number
  y0: number
  w: number
  h: number
  /** Where node x = 0 sits. The LHS widens to the left, so its frame can start before this. */
  ox: number
  title: string
}

/** How far a panel's frame reaches past its base width: to fit the longest text line, and any node out there. */
function extraWidth(rule: Rule, panel: PanelId, baseW: number, growsLeft: boolean): number {
  const need = textSizes.get(rule)?.get(panel)?.need ?? 0
  let extra = Math.max(0, need - baseW)
  for (const n of nodesOf(rule, panel)) {
    const x = n.x ?? 0
    extra = Math.max(extra, growsLeft ? R - x : x + R - baseW)
  }
  return Math.ceil(extra)
}

/** Panels no longer move: the rules sit on one canvas and the rule moves as a whole. Older saved spots are ignored. */
function savedPos(_rule: Rule, _panel: PanelId): { x: number; y: number } | undefined {
  return undefined
}

export function panelGeom(rule: Rule, panel: PanelId): PanelGeom {
  if (panel === 'lhs' || panel === 'rhs') {
    const base = panel === 'lhs' ? LHS_GEOM : RHS_GEOM
    const pos = savedPos(rule, panel) ?? { x: base.x0, y: base.y0 }
    const extra = extraWidth(rule, panel, base.w, panel === 'lhs')
    // The LHS widens leftward (away from the RHS), the RHS rightward.
    const x0 = panel === 'lhs' ? pos.x - extra : pos.x
    return { x0, y0: pos.y, w: base.w + extra, h: base.h, ox: pos.x, title: base.title }
  }
  const i = nacIndex(panel)
  const title = `NAC ${i + 1} · Forbidden`
  const w = NAC_W + extraWidth(rule, panel, NAC_W, false)
  const pos = savedPos(rule, panel)
  if (pos) return { x0: pos.x, y0: pos.y, w, h: NAC_H, ox: pos.x, title }
  // the NAC row: below the lower of the LHS/RHS boxes, each NAC after the one before
  let y0 = 0
  for (const p of ['lhs', 'rhs'] as const) {
    const g = panelGeom(rule, p)
    y0 = Math.max(y0, g.y0 + g.h + TEXT_GAP + textHeight(rule, p) + NAC_ROW_GAP)
  }
  let x0 = NAC_X0
  if (i > 0) {
    const prev = panelGeom(rule, nacId(i - 1))
    x0 = savedPos(rule, nacId(i - 1)) ? NAC_X0 + i * (NAC_W + NAC_GAP) : prev.x0 + prev.w + NAC_GAP
  }
  return { x0, y0, w, h: NAC_H, ox: x0, title }
}

/** Move a panel (and its text box) so its node origin sits at x, y. */
export function setPanelPos(rule: Rule, panel: PanelId, x: number, y: number) {
  rule.panelPos = { ...rule.panelPos, [panel]: { x: Math.round(x), y: Math.round(y) } }
}

/** Ordered list of panel ids for a rule: lhs, rhs, then one per NAC. */
export function panelIds(rule: Rule): PanelId[] {
  const n = rule.nac?.length ?? 0
  const ids: PanelId[] = ['lhs', 'rhs']
  for (let i = 0; i < n; i++) ids.push(nacId(i))
  return ids
}

/** Short human label for headings ("LHS", "RHS", "NAC 1"). */
export function panelLabel(panel: PanelId): string {
  if (panel === 'lhs') return 'LHS'
  if (panel === 'rhs') return 'RHS'
  return `NAC ${nacIndex(panel) + 1}`
}

/** Overall content size of the SVG (grows to fit the NAC row). */
export function viewSize(rule: Rule): { w: number; h: number } {
  const n = rule.nac?.length ?? 0
  const below = LHS_GEOM.y0 + LHS_GEOM.h + TEXT_GAP + TEXT_MIN_H + 20
  if (n === 0) return { w: BASE_W, h: below }
  const w = Math.max(BASE_W, NAC_X0 + n * (NAC_W + NAC_GAP) - NAC_GAP + NAC_X0)
  return { w, h: below + NAC_ROW_GAP + NAC_H + TEXT_GAP + TEXT_MIN_H }
}

/** The nodes array for a panel (PatternNodes for lhs/nac, RhsNodes for rhs). */
export function nodesOf(rule: Rule, p: PanelId): (PatternNode | RhsNode)[] {
  if (p === 'lhs') return rule.lhs.nodes
  if (p === 'rhs') return rule.rhs.nodes
  return rule.nac![nacIndex(p)].nodes
}

/** The edges array for a panel. */
export function edgesOf(rule: Rule, p: PanelId): (PatternEdge | RhsEdge)[] {
  if (p === 'lhs') return rule.lhs.edges
  if (p === 'rhs') return rule.rhs.edges
  return rule.nac![nacIndex(p)].edges
}

export type Sel =
  | { kind: 'node'; panel: PanelId; id: string }
  | { kind: 'edge'; panel: PanelId; id: string }
  | { kind: 'map'; rhsNodeId: string }
  | null

export function panelAt(rule: Rule, x: number, y: number): PanelId | null {
  for (const id of panelIds(rule)) {
    const p = panelGeom(rule, id)
    if (x >= p.x0 && x <= p.x0 + p.w && y >= p.y0 && y <= p.y0 + p.h) return id
  }
  return null
}

export function distToSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax
  const dy = by - ay
  const l2 = dx * dx + dy * dy
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0
  t = Math.max(0, Math.min(1, t))
  const cx = ax + t * dx
  const cy = ay + t * dy
  return (px - cx) ** 2 + (py - cy) ** 2
}

/** Lay out any node lacking coordinates on a circle in its panel. Mutates. */
export function ensureLayout(rule: Rule) {
  for (const panel of panelIds(rule)) {
    const nodes = nodesOf(rule, panel)
    const missing = nodes.filter((n) => n.x == null || n.y == null)
    if (!missing.length) continue
    const p = panelGeom(rule, panel)
    const cx = p.w / 2
    const cy = p.h / 2
    const radius = Math.min(p.w, p.h) * 0.32
    missing.forEach((n, i) => {
      if (missing.length === 1) {
        n.x = cx
        n.y = cy
      } else {
        const a = (i / missing.length) * Math.PI * 2 - Math.PI / 2
        n.x = cx + Math.cos(a) * radius
        n.y = cy + Math.sin(a) * radius
      }
    })
  }
}

/** Rebuild the explicit morphism list from RHS nodes' mapFrom pointers. */
export function syncMorphism(rule: Rule) {
  rule.morphism = rule.rhs.nodes.filter((n) => n.mapFrom).map((n) => ({ lhsNodeId: n.mapFrom!, rhsNodeId: n.id }))
}

/** A fresh expression of `kind`. `firstGlobal` seeds the `global` kind's name. */
export function defaultExpr(kind: PropExpr['kind'], firstGlobal = ''): PropExpr {
  switch (kind) {
    case 'global':
      return { kind: 'global', name: firstGlobal }
    case 'literal':
      return { kind: 'literal', value: '' }
    case 'copy':
      return { kind: 'copy', from: '', key: '' }
    case 'increment':
      return { kind: 'increment', from: '', key: '', by: 1 }
    case 'randInt':
      return { kind: 'randInt', min: 0, max: 10 }
    case 'randFloat':
      return { kind: 'randFloat', min: 0, max: 1 }
    case 'counter':
      return { kind: 'counter' }
    case 'expr':
      return { kind: 'expr', src: '' }
  }
}
