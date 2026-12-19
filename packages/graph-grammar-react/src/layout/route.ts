import type { LayoutKind, LayoutNode } from './types.ts'
import { StaticLayout } from './static.ts'
import { countCrossings, type Segment } from './crossings.ts'
import { DagreLayout } from './dagre.ts'

// ============================================================================
// Route-first layout. The two main routes (Path above, nPath below) run left to
// right from Start to Gym and form a loop. Everything else hangs off them:
//   - a side area with at least LONG_MIN nodes goes OUTSIDE the loop, growing
//     away from the route it is attached to;
//   - a shorter one goes INSIDE the loop, between the two routes;
//   - an area attached to both routes (a bridge) sits in the middle of the gap.
// The gap between the routes is sized from the deepest inside area, so the
// inside areas fit without touching.
// ============================================================================

/** A side area with at least this many nodes counts as long (goes outside). */
export const LONG_MIN = 4

const STEP = 60

/** Most sweeps of swaps the crossing reducer makes before it stops. */
const MAX_PASSES = 8
/** The shake-and-descend search stops after this many rounds or this many ms. */
const MAX_RESTARTS = 400
const RESTART_MS = 700

/** Small seeded random numbers, so the same graph always lays out the same way. */
function mulberry(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const SPINE_LABELS = new Set(['Start', 'Path', 'nPath', 'Pre-Gym', 'Gym'])

type Zone = 'topIn' | 'topOut' | 'botIn' | 'botOut' | 'bridge'

interface Area {
  nodes: LayoutNode[]
  /** layer (steps from the anchor) per node id, 1-based */
  layer: Map<string, number>
  depth: number
  width: number
  anchorX: number
  zone: Zone
}

/** Width of one column slot, a little wider than a node. */
const COL = 30

interface Piece {
  seed: LayoutNode
  members: LayoutNode[]
  anchors: LayoutNode[]
}

/** A chain of rooms that leaves a route at one room and rejoins it at another. */
interface Loop {
  chain: LayoutNode[] // from the left anchor to the right anchor
  route: 'top' | 'bot'
  a: LayoutNode // left anchor
  b: LayoutNode // right anchor
  pa: number // route position of a
  pb: number // route position of b
  zone: Zone
  offl: number // sideways shift of the left column from a
  offr: number // sideways shift of the right column from b
  top: number // highest row it reaches, counted from the route
  base: number // rows under it kept free for nested loops and dead ends
  xl: number // left column
  xr: number // right column
  shape: Array<{ id: string; x: number; level: number }>
}

/** Read a piece as a loop: a plain chain whose two ends touch two different
 *  rooms of one route. Anything else (branching, other anchors) is not a loop. */
function asLoop(p: Piece, adj: Map<string, LayoutNode[]>, order: (n: LayoutNode) => number): Loop | null {
  if (p.anchors.length !== 2) return null
  const [u, v] = p.anchors
  if (u.label !== v.label || (u.label !== 'Path' && u.label !== 'nPath')) return null
  if (order(u) === order(v)) return null
  const [a, b] = order(u) < order(v) ? [u, v] : [v, u]
  if (!p.members.every((m) => (adj.get(m.id) ?? []).length === 2)) return null
  const ids = new Set(p.members.map((m) => m.id))
  const firsts = p.members.filter((m) => (adj.get(m.id) ?? []).some((x) => x.id === a.id))
  if (firsts.length !== 1) return null
  const chain = [firsts[0]]
  let prev: LayoutNode = a
  while (true) {
    const cur = chain[chain.length - 1]
    const next = (adj.get(cur.id) ?? []).filter((x) => x.id !== prev.id)
    if (next.length !== 1) return null
    if (next[0].id === b.id) break
    if (!ids.has(next[0].id) || chain.includes(next[0])) return null
    prev = cur
    chain.push(next[0])
  }
  if (chain.length !== p.members.length) return null
  return {
    chain,
    route: a.label === 'Path' ? 'top' : 'bot',
    a,
    b,
    pa: order(a),
    pb: order(b),
    zone: 'topIn',
    offl: 0,
    offr: 0,
    top: 0,
    base: 0,
    xl: 0,
    xr: 0,
    shape: [],
  }
}

/** Put each loop inside or outside its route. Two loops that interleave (2 to 5
 *  and 4 to 6) cannot share a side without crossing, so they split. Where nothing
 *  conflicts, a long loop goes outside and a short one inside. */
function assignLoopSides(loops: Loop[]) {
  for (const route of ['top', 'bot'] as const) {
    const mine = loops.filter((l) => l.route === route)
    const clash = (p: Loop, q: Loop) =>
      (p.pa < q.pa && q.pa < p.pb && p.pb < q.pb) || (q.pa < p.pa && p.pa < q.pb && q.pb < p.pb)
    const side = new Map<Loop, 0 | 1>()
    for (const start of mine) {
      if (side.has(start)) continue
      side.set(start, 0)
      const group = [start]
      for (let i = 0; i < group.length; i++) {
        for (const o of mine) {
          if (o === group[i] || !clash(group[i], o) || side.has(o)) continue
          side.set(o, side.get(group[i]) === 0 ? 1 : 0)
          group.push(o)
        }
      }
      const weight = (s: 0 | 1) => group.filter((l) => side.get(l) === s).reduce((t, l) => t + l.chain.length, 0)
      let outside: 0 | 1 = weight(1) > weight(0) ? 1 : 0
      if (group.length === 1) outside = group[0].chain.length >= LONG_MIN ? 0 : 1
      for (const l of group) {
        const out = side.get(l) === outside
        l.zone = route === 'top' ? (out ? 'topOut' : 'topIn') : out ? 'botOut' : 'botIn'
      }
    }
  }
}

const layerCounts = (a: Area): Map<number, number> => {
  const m = new Map<number, number>()
  for (const v of a.layer.values()) m.set(v, (m.get(v) ?? 0) + 1)
  return m
}

export class RouteLayout extends StaticLayout {
  readonly kind: LayoutKind = 'route'

  /** Link crossings left after the last layout (straight lines between nodes). */
  crossings = 0

  /** Turn the swap pass off to see the plain left-to-right order. */
  reduceCrossings = true

  /** While rules are firing, plain Dagre keeps up; the full search waits for the end. */
  private generating = false
  private quick: DagreLayout | null = null

  setGenerating(on: boolean) {
    if (on === this.generating) return
    this.generating = on
    if (!on) this.reheat() // the run ended: do the full crossing search now
  }

  run(structural: boolean) {
    if (!structural) return
    if (this.generating) {
      this.quick ??= new DagreLayout(this.h)
      this.quick.setGraph(this.nodes, this.links)
      this.quick.layoutNow().catch(() => undefined)
    } else super.run(structural)
  }

  destroy() {
    this.quick?.destroy()
    super.destroy()
  }

  protected compute() {
    const nodes = this.nodes
    if (!nodes.length) return

    const adj = new Map<string, LayoutNode[]>()
    for (const n of nodes) adj.set(n.id, [])
    for (const l of this.links) {
      if (l.source.id === l.target.id) continue
      adj.get(l.source.id)?.push(l.target)
      adj.get(l.target.id)?.push(l.source)
    }

    const pos = new Map<string, { x: number; y: number }>()
    const start = nodes.find((n) => n.label === 'Start')
    const spine = nodes.filter((n) => SPINE_LABELS.has(n.label))

    if (!start || spine.length < 2) {
      this.fallback(nodes, pos)
    } else {
      this.routeFirst(nodes, spine, start, adj, pos)
    }

    for (const n of nodes) {
      const p = pos.get(n.id)
      if (p) {
        n.x = p.x
        n.y = p.y
      }
      n.fx = null
      n.fy = null
    }
    this.h.onTick()
    this.h.onEnd()
  }

  /** No Start (or no routes yet): a plain grid so nothing is left stacked. */
  private fallback(nodes: LayoutNode[], pos: Map<string, { x: number; y: number }>) {
    const cols = Math.max(1, Math.ceil(Math.sqrt(nodes.length)))
    nodes.forEach((n, i) => pos.set(n.id, { x: (i % cols) * STEP, y: Math.floor(i / cols) * STEP }))
  }

  private routeFirst(
    nodes: LayoutNode[],
    spine: LayoutNode[],
    start: LayoutNode,
    adj: Map<string, LayoutNode[]>,
    pos: Map<string, { x: number; y: number }>,
  ) {
    // --- spine order: pathPos / npathPos when present, else steps from Start ---
    const spineIds = new Set(spine.map((n) => n.id))
    const dist = new Map<string, number>([[start.id, 0]])
    const queue = [start]
    for (let i = 0; i < queue.length; i++) {
      for (const nb of adj.get(queue[i].id) ?? []) {
        if (!spineIds.has(nb.id) || dist.has(nb.id)) continue
        dist.set(nb.id, dist.get(queue[i].id)! + 1)
        queue.push(nb)
      }
    }
    const order = (n: LayoutNode): number => {
      const p = n.label === 'Path' ? n.props?.pathPos : n.label === 'nPath' ? n.props?.npathPos : undefined
      return typeof p === 'number' ? p : (dist.get(n.id) ?? 1)
    }
    const top = spine.filter((n) => n.label === 'Path')
    const bot = spine.filter((n) => n.label === 'nPath')
    const lenTop = Math.max(0, ...top.map(order))
    const lenBot = Math.max(0, ...bot.map(order))
    const steps = Math.max(lenTop, lenBot) + 1
    const topSet = new Set(top.map((n) => n.id))
    const botSet = new Set(bot.map((n) => n.id))

    // --- pieces: connected groups once the spine is removed ---
    const seen = new Set<string>(spineIds)
    const pieces: Piece[] = []
    for (const seed of nodes) {
      if (seen.has(seed.id)) continue
      const members: LayoutNode[] = []
      const anchors = new Set<LayoutNode>()
      const stack = [seed]
      seen.add(seed.id)
      while (stack.length) {
        const cur = stack.pop()!
        members.push(cur)
        for (const nb of adj.get(cur.id) ?? []) {
          if (spineIds.has(nb.id)) anchors.add(nb)
          else if (!seen.has(nb.id)) {
            seen.add(nb.id)
            stack.push(nb)
          }
        }
      }
      pieces.push({ seed, members, anchors: [...anchors] })
    }

    // --- loops: a chain that leaves a route and rejoins the same route ---
    const loops: Loop[] = []
    const rest: Piece[] = []
    for (const p of pieces) {
      const loop = asLoop(p, adj, order)
      if (loop) loops.push(loop)
      else rest.push(p)
    }
    assignLoopSides(loops)

    // Columns where a loop climbs away from its two anchors. Several loops can
    // meet at one anchor, so they take side-by-side slots, the widest nearest the
    // middle, which keeps nested loops nested.
    const slots = new Map<string, Loop[]>()
    const slotKey = (l: Loop, right: boolean) => `${l.zone}|${right ? l.b.id : l.a.id}|${right ? 'L' : 'R'}`
    for (const l of loops) {
      for (const right of [false, true]) {
        const key = slotKey(l, right)
        const list = slots.get(key) ?? []
        list.push(l)
        slots.set(key, list)
      }
    }
    const mostPer = { top: [0, 0], bot: [0, 0] }
    for (const [key, list] of slots) {
      list.sort((p, q) => q.pb - q.pa - (p.pb - p.pa) || q.chain.length - p.chain.length)
      const toRight = key.endsWith('|R')
      list.forEach((l, i) => {
        const off = COL / 2 + COL * i
        if (toRight) l.offl = off
        else l.offr = -off
      })
      const slot = mostPer[list[0].route]
      slot[toRight ? 0 : 1] = Math.max(slot[toRight ? 0 : 1], list.length)
    }
    const spacing = (route: 'top' | 'bot') => {
      const [r, l] = mostPer[route]
      return r + l === 0 ? 0 : COL * (r + l - 1) + COL
    }
    const span = Math.max(steps * STEP, spacing('top') * (lenTop + 1), spacing('bot') * (lenBot + 1))
    const xOf = (n: LayoutNode): number => {
      if (n.label === 'Start') return 0
      if (n.label === 'Pre-Gym') return span
      if (n.label === 'Gym') return span + STEP
      const len = n.label === 'Path' ? lenTop : lenBot
      return (order(n) / (len + 1)) * span
    }

    // --- the other pieces: dead ends and bridges, hung as areas ---
    const areas: Area[] = []
    const ends: Area[] = [] // attached only to Start / Pre-Gym / Gym
    for (const { seed, members, anchors: anchorList } of rest) {
      const onTop = anchorList.filter((a) => topSet.has(a.id))
      const onBot = anchorList.filter((a) => botSet.has(a.id))
      const long = members.length >= LONG_MIN
      let zone: Zone
      if (onTop.length && onBot.length) zone = 'bridge'
      else if (onTop.length) zone = long ? 'topOut' : 'topIn'
      else if (onBot.length) zone = long ? 'botOut' : 'botIn'
      else zone = 'bridge' // no route anchor; handled below
      const home = onTop.length || onBot.length ? [...onTop, ...onBot] : anchorList
      const anchorX = home.length ? home.reduce((s, a) => s + xOf(a), 0) / home.length : span / 2

      // layers: steps from the nearest anchor (or the seed if nothing anchors it)
      const layer = new Map<string, number>()
      const memberIds = new Set(members.map((m) => m.id))
      const first = members.filter((m) => (adj.get(m.id) ?? []).some((nb) => spineIds.has(nb.id)))
      const roots = first.length ? first : [seed]
      const q: LayoutNode[] = []
      for (const r of roots) {
        layer.set(r.id, 1)
        q.push(r)
      }
      for (let i = 0; i < q.length; i++) {
        for (const nb of adj.get(q[i].id) ?? []) {
          if (!memberIds.has(nb.id) || layer.has(nb.id)) continue
          layer.set(nb.id, layer.get(q[i].id)! + 1)
          q.push(nb)
        }
      }
      const perLayer = new Map<number, number>()
      for (const v of layer.values()) perLayer.set(v, (perLayer.get(v) ?? 0) + 1)
      const area: Area = {
        nodes: members,
        layer,
        depth: Math.max(...layer.values()),
        width: Math.max(...perLayer.values()) * STEP,
        anchorX,
        zone,
      }
      // Only on Start / Pre-Gym / Gym: park to the left or right of the loop.
      if (!onTop.length && !onBot.length && anchorList.length) ends.push(area)
      else areas.push(area)
    }

    // --- loop shapes: a U up from each anchor, stacked by nesting ---
    const byWidth = [...loops].sort((p, q) => p.pb - p.pa - (q.pb - q.pa) || p.chain.length - q.chain.length)
    const doneLoops: Loop[] = []
    for (const l of byWidth) {
      const xl = xOf(l.a) + l.offl
      const xr = xOf(l.b) + l.offr
      const k = l.chain.length
      const cap = Math.max(0, Math.floor((xr - xl) / COL) - 1)
      const m = Math.min(cap, k)
      const hl = Math.ceil((k - m) / 2)
      const hr = Math.floor((k - m) / 2)
      const height = Math.max(1, hl, hr)
      let base = 0
      for (const o of doneLoops) {
        // nested, or interleaved with nowhere else to go: sit on top of it
        if (o.zone === l.zone && l.pa < o.pb && o.pa < l.pb) base = Math.max(base, o.top)
      }
      for (const a of areas) {
        if (a.zone === l.zone && a.anchorX >= xl - STEP && a.anchorX <= xr + STEP) base = Math.max(base, a.depth)
      }
      l.top = base + height
      l.base = base
      l.xl = xl
      l.xr = xr
      l.shape = l.chain.map((n, i) => {
        if (i < hl) return { id: n.id, x: xl, level: base + 1 + i }
        if (i < hl + m) return { id: n.id, x: xl + ((i - hl + 1) * (xr - xl)) / (m + 1), level: base + height }
        return { id: n.id, x: xr, level: base + k - i }
      })
      doneLoops.push(l)
    }

    // --- gap between the routes, from the deepest inside area or loop ---
    const depthIn = (z: Zone) =>
      Math.max(
        0,
        ...areas.filter((a) => a.zone === z).map((a) => a.depth),
        ...loops.filter((l) => l.zone === z).map((l) => l.top),
      )
    const bridgeRows = Math.max(0, ...areas.filter((a) => a.zone === 'bridge').map((a) => a.depth))
    const dTop = depthIn('topIn')
    const dBot = depthIn('botIn')
    const rows = dTop + dBot + Math.max(1, bridgeRows) + 2
    const gap = rows * STEP
    const yTop = -gap / 2
    const yBot = gap / 2
    const yMid = yTop + (dTop + 1 + (Math.max(1, bridgeRows) - 1) / 2) * STEP
    const yAt = (zone: Zone, level: number): number =>
      zone === 'topIn'
        ? yTop + level * STEP
        : zone === 'botIn'
          ? yBot - level * STEP
          : zone === 'topOut'
            ? yTop - level * STEP
            : yBot + level * STEP

    for (const n of spine) {
      const y = n.label === 'Path' ? yTop : n.label === 'nPath' ? yBot : 0
      pos.set(n.id, { x: xOf(n), y })
    }
    for (const l of loops) for (const p of l.shape) pos.set(p.id, { x: p.x, y: yAt(l.zone, p.level) })

    const zones: Zone[] = ['topIn', 'topOut', 'botIn', 'botOut', 'bridge']
    const zoneOrder = new Map<Zone, Area[]>()
    for (const z of zones)
      zoneOrder.set(
        z,
        areas.filter((a) => a.zone === z).sort((a, b) => a.anchorX - b.anchorX),
      )

    const placed = new Set<string>(spineIds)
    for (const a of [...areas, ...ends]) for (const m of a.nodes) placed.add(m.id)
    for (const l of loops) for (const n of l.chain) placed.add(n.id)

    const botDepth = Math.max(
      0,
      ...areas.filter((a) => a.zone === 'botOut').map((a) => a.depth),
      ...loops.filter((l) => l.zone === 'botOut').map((l) => l.top),
    )
    const floor = yBot + (botDepth + 2) * STEP

    /** Put every non-spine node where the current area / node order says. */
    const place = () => {
      // pack each zone left to right so areas in it never overlap
      for (const zone of zones) {
        let edge = -Infinity
        for (const a of zoneOrder.get(zone)!) {
          let left = Math.max(a.anchorX - a.width / 2, edge)
          // Step past any loop whose rows this area would run into.
          for (let moved = true; moved;) {
            moved = false
            for (const l of loops) {
              if (l.zone !== zone || l.base >= a.depth) continue
              if (left + STEP / 2 < l.xr + COL && left + a.width - STEP / 2 > l.xl - COL) {
                left = l.xr + COL + STEP / 2
                moved = true
              }
            }
          }
          edge = left + a.width + STEP / 2
          const cx = left + a.width / 2
          const perLayer = layerCounts(a)
          const counter = new Map<number, number>()
          for (const m of a.nodes) {
            const k = a.layer.get(m.id)!
            const i = counter.get(k) ?? 0
            counter.set(k, i + 1)
            const x = cx + (i - (perLayer.get(k)! - 1) / 2) * STEP
            let y: number
            if (zone === 'topIn') y = yTop + k * STEP
            else if (zone === 'botIn') y = yBot - k * STEP
            else if (zone === 'topOut') y = yTop - k * STEP
            else if (zone === 'botOut') y = yBot + k * STEP
            else y = yMid + (k - 1) * STEP
            pos.set(m.id, { x, y })
          }
        }
      }

      // areas hanging only off Start (left) or Pre-Gym / Gym (right)
      let leftY = 0
      let rightY = 0
      for (const a of ends) {
        const leftSide = a.anchorX < span / 2
        const baseX = leftSide ? -STEP : span + 2 * STEP
        const dir = leftSide ? -1 : 1
        const y0 = leftSide ? leftY : rightY
        const perLayer = layerCounts(a)
        const counter = new Map<number, number>()
        for (const m of a.nodes) {
          const k = a.layer.get(m.id)!
          const i = counter.get(k) ?? 0
          counter.set(k, i + 1)
          pos.set(m.id, { x: baseX + dir * (k - 1) * STEP, y: y0 + (i - (perLayer.get(k)! - 1) / 2) * STEP })
        }
        if (leftSide) leftY += a.width + STEP
        else rightY += a.width + STEP
      }

      // anything not reached at all: a row under everything
      let lone = 0
      for (const n of nodes) {
        if (placed.has(n.id)) continue
        pos.set(n.id, { x: lone * STEP, y: floor })
        lone++
      }
    }

    // --- cut crossings: keep any swap that lowers the count, until none does ---
    const segments: Segment[] = this.links.map((l) => ({ a: l.source.id, b: l.target.id }))
    place()
    let best = countCrossings(segments, pos)
    const done = () => best === 0
    const tryKeep = (swap: () => void, undo: () => void): boolean => {
      swap()
      place()
      const c = countCrossings(segments, pos)
      if (c < best) {
        best = c
        return true
      }
      undo()
      return false
    }
    const descend = () => {
      for (let pass = 0; pass < MAX_PASSES && !done(); pass++) {
        let improved = false
        // 1. neighbouring areas in the same zone trade places
        for (const zone of zones) {
          const list = zoneOrder.get(zone)!
          for (let i = 0; i + 1 < list.length && !done(); i++) {
            const swap = () => ([list[i], list[i + 1]] = [list[i + 1], list[i]])
            if (tryKeep(swap, swap)) improved = true
          }
        }
        // 2. nodes on the same layer of one area trade places
        for (const a of [...areas, ...ends]) {
          for (let i = 0; i < a.nodes.length && !done(); i++) {
            for (let j = i + 1; j < a.nodes.length && !done(); j++) {
              if (a.layer.get(a.nodes[i].id) !== a.layer.get(a.nodes[j].id)) continue
              const swap = () => ([a.nodes[i], a.nodes[j]] = [a.nodes[j], a.nodes[i]])
              if (tryKeep(swap, swap)) improved = true
            }
          }
        }
        if (!improved) break
      }
    }
    if (this.reduceCrossings) {
      descend()
      // Stuck above zero: shake the order up and descend again, keeping the best
      // arrangement seen, until the time budget runs out.
      type Slot = { list: unknown[]; area?: Area }
      const slots: Slot[] = [
        ...zones.map((z) => ({ list: zoneOrder.get(z)! as unknown[] })),
        ...[...areas, ...ends].map((a) => ({ list: a.nodes as unknown[], area: a })),
      ]
      const snapshot = () => slots.map((s) => [...s.list])
      const restore = (saved: unknown[][]) => slots.forEach((s, i) => s.list.splice(0, s.list.length, ...saved[i]))
      let bestState = snapshot()
      const t0 = performance.now()
      const rnd = mulberry(nodes.length * 7919 + this.links.length)
      for (let round = 0; best > 0 && round < MAX_RESTARTS && performance.now() - t0 < RESTART_MS; round++) {
        const keep = best
        restore(bestState)
        const shake = 2 + Math.floor(rnd() * 4)
        for (let k = 0; k < shake; k++) {
          const { list, area } = slots[Math.floor(rnd() * slots.length)]
          if (list.length < 2) continue
          const i = Math.floor(rnd() * list.length)
          const j = Math.floor(rnd() * list.length)
          // nodes of one area only trade places within a layer
          const id = (k: number) => (list[k] as LayoutNode).id
          if (area && area.layer.get(id(i)) !== area.layer.get(id(j))) continue
          ;[list[i], list[j]] = [list[j], list[i]]
        }
        place()
        best = countCrossings(segments, pos)
        descend()
        if (best < keep) bestState = snapshot()
        else best = keep
      }
      restore(bestState)
    }
    place()
    this.crossings = countCrossings(segments, pos)
  }
}
