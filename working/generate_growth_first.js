// @ts-check
/* eslint-disable no-unused-vars */
// Growth-first generate script for the Generate tab of the graph-grammar workbench.
// Pick it in the tab's Script list. generate_loop_first.js is the loop-first method.
//
// Save this file in VS Code, then click Run on the Generate tab. Run reads this
// file again, hands generate() an empty graph, and shows the map it makes. The
// same seed gives the same map; New map picks a new seed. If generate() throws,
// the canvas goes blank and the Console shows the error with its line.
//
// console.log output shows in the Console. Log a node, or an array of nodes, to
// get a link that selects it on the map.
//
// The canvas places each node by its gx and gy props, at any value, not just whole
// numbers. gy goes up the screen. showLayer(name, data) draws extra things under the
// map, and the tab lists each one as a checkbox (see mapLayers.ts for the kinds).
//
// The shared helpers (node, at, pick, addNode...) come in as `helpers`, the same set
// populate.js gets. They live in packages/graph-grammar-react/src/scriptHelpers.ts.
//
// Steps so far:
//   1. Sites: a Poisson disc with a field gap. Each spot's minimum gap comes from a
//      noise field, so cells come out big in some patches and small in others.

/**
 * @typedef {{ id: string, label: string, props: Record<string, any>, x?: number, y?: number }} Node
 * @typedef {{ id: string, source: string, target: string, label: string, directed: boolean, props: Record<string, any> }} Link
 * @typedef {{ nodes: Node[], edges: Link[] }} Graph
 * @typedef {{ next(): number, int(lo: number, hi: number): number, float(lo: number, hi: number): number }} Rng
 * @typedef {import('../packages/graph-grammar-react/src/scriptHelpers.ts').ScriptHelpers<Node, Link>} Helpers
 * @typedef {{ gx: number, gy: number }} Point
 * @typedef {{ gx: number, gy: number, gap: number }} Site
 */

// =======================================================================
// ============================== settings ===============================
// =======================================================================

// Box: the map spans -boxHalfWidth to boxHalfWidth across and -boxHalfHeight to boxHalfHeight
// up. A stand-in until map size from gym and loop is settled.
const boxHalfWidth = 10
const boxHalfHeight = 10

// Gap field: smooth noise from 0 to 1 over the box. A spot's gap is how close another site may
// come to a site placed there: gapMin where the field is 0, gapMax where it is 1.
const gapMin = 0.7 // the smallest cells, and the shortest a link can ever be
const gapMax = 2.2 // the biggest cells
const gapNoiseScale = 7 // map units across one patch in the first octave
const gapNoiseOctaves = 2 // each octave is half the size and half the strength of the one before

// Which gap a new point and an old site must keep when their two gaps differ:
// 'bigger' (the bigger of the two), 'new' (the new point's own gap) or 'average'.
/** @type {'bigger' | 'new' | 'average'} */
const GAP_RULE = 'bigger'

// Random points tried in the box. A point is kept when it keeps its gap from every site so far.
// More tries pack the box tighter; past a point, almost every new try is rejected.
const siteTries = 40000

// The gap field layer: one square every fieldStep map units.
const fieldStep = 0.5
// Sides on each gap circle in the 'gap circles' layer.
const circleSides = 24

/**
 * @param {object} input
 * @param {Graph} input.graph Starts empty. Add nodes and links to it.
 * @param {Rng} input.rng Seeded with the tab's seed, so the same seed gives the same map.
 * @param {Helpers} input.helpers The shared helpers: node, at, pick, addNode and the rest.
 * @param {(name: string, data: Record<string, any>) => void} input.showLayer Draws a named layer under the map. The tab lists it as a checkbox.
 */
export function generate({ graph, rng, helpers, showLayer }) {
  // =======================================================================
  // ============================== helpers ================================
  // =======================================================================
  // The workbench hands these in (packages/graph-grammar-react/src/scriptHelpers.ts), made fresh
  // for each run around this graph and rng, so the same graph and seed give the same result.
  // Add and remove nodes with addNode and removeNode so node() and at() keep up. Do not move a
  // node by changing its gx or gy: at() would lose it. To relabel a node or set a prop, assign
  // it: n.label = 'field', n.props.role = 'puzzle'.
  const {
    node,
    cells,
    at,
    links,
    neighbours,
    linkBetween,
    exists,
    get,
    getAll,
    randInt,
    randFloat,
    chance,
    pick,
    shuffle,
    path,
    dist,
    addNode,
    removeNode,
    addLink,
    removeLink,
  } = helpers

  /** The text key a Map or Set uses for a grid cell or bucket: '4,-9'. @param {number} gx @param {number} gy */
  const cellKey = (gx, gy) => `${gx},${gy}`

  /** A number cut to this many decimals, so the Inspector and Console read cleanly. @param {number} v @param {number} places */
  const round = (v, places) => Math.round(v * 10 ** places) / 10 ** places

  // =======================================================================
  // ============================== gap field ==============================
  // =======================================================================

  /**
   * One octave of Perlin noise. Each lattice point (every `scale` map units) gets a random
   * slope; a spot's value blends the slopes of the 4 points around it. Returns a function
   * from a spot (any gx, gy) to a value of about -0.7 to 0.7.
   * @param {number} scale map units between lattice points
   */
  const perlinOctave = (scale) => {
    /** @type {Map<string, { x: number, y: number }>} */
    const slopes = new Map()
    /** @param {number} i @param {number} j */
    const slopeAt = (i, j) => {
      const key = cellKey(i, j)
      let slope = slopes.get(key)
      if (!slope) {
        const angle = rng.next() * Math.PI * 2
        slope = { x: Math.cos(angle), y: Math.sin(angle) }
        slopes.set(key, slope)
      }
      return slope
    }
    /** Smooth 0-to-1 curve, so the blend has no creases at lattice lines. @param {number} t */
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10)
    // A random offset per octave, so lattice points do not sit on whole units.
    const offsetX = rng.next()
    const offsetY = rng.next()
    /** @param {number} gx @param {number} gy */
    return (gx, gy) => {
      const x = gx / scale + offsetX
      const y = gy / scale + offsetY
      const i = Math.floor(x)
      const j = Math.floor(y)
      const fx = x - i
      const fy = y - j
      /** How much the corner's slope raises this spot. @param {number} di @param {number} dj */
      const corner = (di, dj) => {
        const slope = slopeAt(i + di, j + dj)
        return slope.x * (fx - di) + slope.y * (fy - dj)
      }
      const u = fade(fx)
      const v = fade(fy)
      const bottom = corner(0, 0) + u * (corner(1, 0) - corner(0, 0))
      const top = corner(0, 1) + u * (corner(1, 1) - corner(0, 1))
      return bottom + v * (top - bottom)
    }
  }

  /**
   * The gap field: Perlin octaves, stretched so the lowest spot in the box is 0 and the highest
   * is 1. The lowest and highest come from a sample every fieldStep; a spot between samples can
   * land a little outside, so the result is clamped to 0..1.
   */
  const makeGapField = () => {
    /** @type {{ noise: (gx: number, gy: number) => number, strength: number }[]} */
    const octaves = []
    for (let o = 0; o < gapNoiseOctaves; o++) {
      octaves.push({ noise: perlinOctave(gapNoiseScale / 2 ** o), strength: 0.5 ** o })
    }
    /** @param {number} gx @param {number} gy */
    const raw = (gx, gy) => {
      let h = 0
      for (const o of octaves) h += o.strength * o.noise(gx, gy)
      return h
    }
    let lowest = Infinity
    let highest = -Infinity
    for (let gx = -boxHalfWidth; gx <= boxHalfWidth; gx += fieldStep) {
      for (let gy = -boxHalfHeight; gy <= boxHalfHeight; gy += fieldStep) {
        const h = raw(gx, gy)
        lowest = Math.min(lowest, h)
        highest = Math.max(highest, h)
      }
    }
    const span = highest - lowest || 1
    /** @param {number} gx @param {number} gy */
    return (gx, gy) => Math.min(1, Math.max(0, (raw(gx, gy) - lowest) / span))
  }

  // =======================================================================
  // ============================== sites ==================================
  // =======================================================================

  /**
   * The gap a new point and an old site must keep, by GAP_RULE.
   * @param {number} newGap the new point's gap
   * @param {number} oldGap the old site's gap
   */
  const pairGap = (newGap, oldGap) => {
    if (GAP_RULE === 'new') return newGap
    if (GAP_RULE === 'average') return (newGap + oldGap) / 2
    return Math.max(newGap, oldGap)
  }

  /** Which bucket a spot is in. Buckets are gapMax wide, so no pair gap reaches past the 9 around a spot. @param {number} gx @param {number} gy */
  const bucketOf = (gx, gy) => ({ bx: Math.floor(gx / gapMax), by: Math.floor(gy / gapMax) })

  /**
   * Poisson disc with a field gap: try siteTries random points in the box, and keep each one
   * that keeps pairGap from every site kept so far. Kept sites go in buckets, so a point only
   * checks the sites in its own bucket and the 8 around it.
   * @param {(gx: number, gy: number) => number} gapAt
   */
  const placeSites = (gapAt) => {
    /** @type {Site[]} */
    const sites = []
    /** Site indexes by bucket key. @type {Map<string, number[]>} */
    const buckets = new Map()

    /** True when a new point at (gx, gy) with this gap keeps its gap from every nearby site. @param {number} gx @param {number} gy @param {number} gap */
    const fits = (gx, gy, gap) => {
      const { bx, by } = bucketOf(gx, gy)
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (const i of buckets.get(cellKey(bx + dx, by + dy)) ?? []) {
            const s = sites[i]
            const need = pairGap(gap, s.gap)
            if ((s.gx - gx) ** 2 + (s.gy - gy) ** 2 < need * need) return false
          }
        }
      }
      return true
    }

    for (let t = 0; t < siteTries; t++) {
      const gx = randFloat(-boxHalfWidth, boxHalfWidth)
      const gy = randFloat(-boxHalfHeight, boxHalfHeight)
      const gap = gapAt(gx, gy)
      if (!fits(gx, gy, gap)) continue
      const { bx, by } = bucketOf(gx, gy)
      const key = cellKey(bx, by)
      const list = buckets.get(key)
      if (list) list.push(sites.length)
      else buckets.set(key, [sites.length])
      sites.push({ gx, gy, gap })
    }
    return { sites, buckets }
  }

  /**
   * The shortest distance between two sites, a check on the gap floor: it can never be under
   * gapMin. Only sites in touching buckets are compared, which always holds the closest pair
   * once any pair sits closer than gapMax.
   * @param {Site[]} sites
   * @param {Map<string, number[]>} buckets
   */
  const closestPair = (sites, buckets) => {
    let closest = Infinity
    sites.forEach((s, i) => {
      const { bx, by } = bucketOf(s.gx, s.gy)
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (const j of buckets.get(cellKey(bx + dx, by + dy)) ?? []) {
            if (j > i) closest = Math.min(closest, Math.hypot(sites[j].gx - s.gx, sites[j].gy - s.gy))
          }
        }
      }
    })
    return closest
  }

  // =======================================================================
  // ============================== layers =================================
  // =======================================================================

  /** The gap at a square every fieldStep over the box, for the 'gap field' layer. @param {(gx: number, gy: number) => number} gapAt */
  const gapFieldLayer = (gapAt) => {
    const points = []
    for (let gx = -boxHalfWidth; gx <= boxHalfWidth; gx += fieldStep) {
      for (let gy = -boxHalfHeight; gy <= boxHalfHeight; gy += fieldStep) {
        points.push({ gx, gy, value: round(gapAt(gx, gy), 2) })
      }
    }
    return { kind: 'heat', points, cell: fieldStep }
  }

  /** The box edge as 4 lines. */
  const boxLayer = () => {
    const corners = [
      { gx: -boxHalfWidth, gy: -boxHalfHeight },
      { gx: boxHalfWidth, gy: -boxHalfHeight },
      { gx: boxHalfWidth, gy: boxHalfHeight },
      { gx: -boxHalfWidth, gy: boxHalfHeight },
    ]
    const lines = corners.map((from, i) => ({ from, to: corners[(i + 1) % corners.length] }))
    return { kind: 'lines', lines, color: '#868e96' }
  }

  /**
   * A circle of radius gap / 2 around each site. With GAP_RULE 'bigger' no two circles ever
   * overlap; with 'new' they can, where a small-gap point sat down next to a big-gap site.
   * @param {Site[]} sites
   */
  const gapCirclesLayer = (sites) => {
    /** @type {{ from: Point, to: Point }[]} */
    const lines = []
    for (const s of sites) {
      const r = s.gap / 2
      for (let k = 0; k < circleSides; k++) {
        const a = (k / circleSides) * Math.PI * 2
        const b = ((k + 1) / circleSides) * Math.PI * 2
        lines.push({
          from: { gx: s.gx + r * Math.cos(a), gy: s.gy + r * Math.sin(a) },
          to: { gx: s.gx + r * Math.cos(b), gy: s.gy + r * Math.sin(b) },
        })
      }
    }
    return { kind: 'lines', lines, color: 'rgba(116,192,252,0.6)', width: 1 }
  }

  // =======================================================================
  // ============================== actions ================================
  // =======================================================================

  // 1. Sites: the gap field, then the Poisson disc. Each kept point becomes a 'site' node.
  const gapField = makeGapField()
  /** @param {number} gx @param {number} gy */
  const gapAt = (gx, gy) => gapMin + (gapMax - gapMin) * gapField(gx, gy)
  const { sites, buckets } = placeSites(gapAt)
  for (const s of sites) addNode('site', { gx: round(s.gx, 3), gy: round(s.gy, 3), gap: round(s.gap, 2) })

  showLayer('gap field', gapFieldLayer(gapAt))
  showLayer('gap circles', gapCirclesLayer(sites))
  showLayer('box', boxLayer())

  console.log(
    `${sites.length} sites from ${siteTries} tries | gap ${gapMin} to ${gapMax}, rule '${GAP_RULE}' | closest pair: ${closestPair(sites, buckets).toFixed(3)} | box ${boxHalfWidth * 2} x ${boxHalfHeight * 2}`,
  )
  console.log('nodes:', graph.nodes.length, '| links:', graph.edges.length)
}
