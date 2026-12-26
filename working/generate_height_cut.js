// @ts-check
/* eslint-disable no-unused-vars */
// Height-cut generate script for the Generate tab of the graph-grammar workbench: a copy of
// generate_growth_first.js with a height field that cuts links. Pick it in the tab's Script list.
// generate_growth_first.js stays without height; the same seed gives the same board in both.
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
//   2. Cells: each site's Voronoi cell, cut from the box by the halfway line to each
//      nearby site, and the neighbour pairs (two cells that share an edge). The pairs
//      stay in this script as a list and a layer; no links yet.
//   3. Height: a second noise field, sampled at each site. A pair whose slope is over slopeCut
//      is cut (a cliff), over slopeLedge is a ledge (one way, high to low), and the rest are open.
//      Every pair is a graph link: 'open' (undirected), 'ledge' (directed, high to low) or
//      'cliff' (undirected, not walkable).

/**
 * @typedef {{ id: string, label: string, props: Record<string, any>, x?: number, y?: number }} Node
 * @typedef {{ id: string, source: string, target: string, label: string, directed: boolean, props: Record<string, any> }} Link
 * @typedef {{ nodes: Node[], edges: Link[] }} Graph
 * @typedef {{ next(): number, int(lo: number, hi: number): number, float(lo: number, hi: number): number }} Rng
 * @typedef {import('../packages/graph-grammar-react/src/scriptHelpers.ts').ScriptHelpers<Node, Link>} Helpers
 * @typedef {{ gx: number, gy: number }} Point
 * @typedef {{ gx: number, gy: number, gap: number }} Site
 * @typedef {{ gx: number, gy: number, tag: number }} CellCorner A cell corner. tag is the site whose halfway line makes the edge from this corner to the next one, or -1 for the box.
 * @typedef {{ site: number, points: Point[], neighbours: { site: number, border: number }[], area: number, edge: boolean }} Cell edge is true when the box cut the cell.
 * @typedef {{ a: number, b: number, border: number, from: Point, to: Point }} NeighbourPair Sites a and b (a < b) whose cells share the edge from-to; border is its length.
 * @typedef {'open' | 'ledge' | 'cut'} Terrain
 * @typedef {NeighbourPair & { slope: number, terrain: Terrain, down: number }} TerrainPair A neighbour pair with its slope and terrain. down is the low site, the one a ledge drops to.
 */

// =======================================================================
// ============================== settings ===============================
// =======================================================================

// Which map this is, copied from generate_loop_first.js. progress is 0 at loop 1 gym 1 and 1 at
// the last gym of the last loop.
const loop = 1
const loopMax = 6
const gymMap = 1
const gymMax = 9
const progress = ((loop - 1) * gymMax + gymMap - 1) / (loopMax * gymMax - 1)

// Box: the map spans -boxHalfWidth to boxHalfWidth across and -boxHalfHeight to boxHalfHeight
// up. Both run from boxHalfMin at progress 0 to boxHalfMax at progress 1.
const boxHalfMin = 5
const boxHalfMax = 11 // PLACEHOLDER: boxHalfMin times loop-first's distMax / distMin (30 / 14)
const boxHalfWidth = boxHalfMin + progress * (boxHalfMax - boxHalfMin)
const boxHalfHeight = boxHalfWidth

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

// Random points tried in the box, per square map unit. A point is kept when it keeps its gap from
// every site so far. More tries pack the box tighter; past a point, almost every new try is
// rejected. Tries scale with the box's area, so a bigger box packs as tightly as a small one.
const siteTriesPerArea = 400 // 40000 tries on the 10 x 10 box
const siteTries = Math.round(siteTriesPerArea * (2 * boxHalfWidth) * (2 * boxHalfHeight))

// The gap field layer: one square every fieldStep map units.
const fieldStep = 0.5
// Sides on each gap circle in the 'gap circles' layer.
const circleSides = 24
// Neighbour pairs whose shared border is shorter than this are thin. They show in the
// 'thin neighbours' layer.
const thinBorder = 0.25
// true: thin pairs are not neighbours (left out of pairs and of each cell's exits).
// false: they stay neighbours like any other pair.
const trimThin = true

// Height: a second noise field, apart from the gap field. heightScale turns the raw noise (about
// -1 to 1) into height units. Height is not stretched to the box, so a flat seed stays flat and a
// rough one gets more cliffs. A pair's slope is its height gap over the distance between its two
// sites, so big and small cells are judged the same way.
const heightScale = 10
const heightNoiseScale = 6 // map units across one hill in the first octave
const heightNoiseOctaves = 3 // each octave is half the size and half the strength of the one before
// Slope cut-offs, in height units per map unit. Over slopeCut a pair is cut (a cliff). Over
// slopeLedge it is a ledge: one way, from the high site down to the low one. Below, it is open.
// PLACEHOLDER: from a rough test on 60 seeds, about 30% of pairs are over 1.6 and 15% over 2.2.
const slopeLedge = 1.6
const slopeCut = 2.2
// The 'open links by height' layer: each open link is a band this many map units wide, cut into
// heightLinkSteps pieces, each coloured by the height at its spot between the two sites.
const heightLinkWidth = 0.1
const heightLinkSteps = 8
// The band's colour: one hue, dark and dull at the lowest site height, light and strong at the
// highest. Hue is 0 to 360 (210 is blue); saturation and lightness are 0 to 100.
const heightLinkHue = 210
const heightLinkLow = { saturation: 50, lightness: 15 }
const heightLinkHigh = { saturation: 100, lightness: 75 }
// How opaque the bands are, from 0 (see-through) to 1 (solid).
const heightLinkAlpha = 0.8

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
   * Perlin octaves added up: the first is `scale` map units across at strength 1, and each next
   * one is half the size and half the strength. Returns a function from a spot to the raw sum.
   * @param {number} scale
   * @param {number} octaveCount
   */
  const noiseSum = (scale, octaveCount) => {
    /** @type {{ noise: (gx: number, gy: number) => number, strength: number }[]} */
    const octaves = []
    for (let o = 0; o < octaveCount; o++) {
      octaves.push({ noise: perlinOctave(scale / 2 ** o), strength: 0.5 ** o })
    }
    /** @param {number} gx @param {number} gy */
    return (gx, gy) => {
      let h = 0
      for (const o of octaves) h += o.strength * o.noise(gx, gy)
      return h
    }
  }

  /**
   * The gap field: Perlin octaves, stretched so the lowest spot in the box is 0 and the highest
   * is 1. The lowest and highest come from a sample every fieldStep; a spot between samples can
   * land a little outside, so the result is clamped to 0..1.
   */
  const makeGapField = () => {
    const raw = noiseSum(gapNoiseScale, gapNoiseOctaves)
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
  // ============================== cells ==================================
  // =======================================================================
  // A site's cell is every spot closer to it than to any other site. Start from the box and cut it
  // with the halfway line to each nearby site, keeping the site's side. Each corner remembers which
  // line made the edge that leaves it, so the finished cell's edges name its neighbours.

  /** An edge shorter than this is a rounding leftover, not a border. */
  const minEdge = 1e-6

  /** The box as a cell to cut down. Its edges are tagged -1 (the box). @returns {CellCorner[]} */
  const boxCorners = () => [
    { gx: -boxHalfWidth, gy: -boxHalfHeight, tag: -1 },
    { gx: boxHalfWidth, gy: -boxHalfHeight, tag: -1 },
    { gx: boxHalfWidth, gy: boxHalfHeight, tag: -1 },
    { gx: -boxHalfWidth, gy: boxHalfHeight, tag: -1 },
  ]

  /**
   * Cut a cell by the halfway line between site s and site o (index oi), keeping s's side. Corners
   * on s's side stay. Where an edge crosses the line, a new corner goes in: the one where the cell
   * leaves s's side starts an edge along the line, tagged oi.
   * @param {CellCorner[]} corners
   * @param {Site} s
   * @param {Site} o
   * @param {number} oi
   */
  const cutCell = (corners, s, o, oi) => {
    const nx = o.gx - s.gx
    const ny = o.gy - s.gy
    const mx = (s.gx + o.gx) / 2
    const my = (s.gy + o.gy) / 2
    /** Above 0 on o's side of the line, 0 or below on s's side. @param {Point} p */
    const side = (p) => (p.gx - mx) * nx + (p.gy - my) * ny
    /** @type {CellCorner[]} */
    const out = []
    for (let k = 0; k < corners.length; k++) {
      const cur = corners[k]
      const next = corners[(k + 1) % corners.length]
      const a = side(cur)
      const b = side(next)
      /** Where the edge cur-next crosses the line, as a corner whose edge is tagged `tag`. @param {number} tag */
      const cross = (tag) => {
        const t = a / (a - b)
        return { gx: cur.gx + t * (next.gx - cur.gx), gy: cur.gy + t * (next.gy - cur.gy), tag }
      }
      if (a <= 0) {
        out.push(cur)
        if (b > 0) out.push(cross(oi))
      } else if (b <= 0) out.push(cross(cur.tag))
    }
    return out
  }

  /**
   * The corners of site i's cell: the box cut by the halfway line to every site in the buckets
   * within `reach` of its own. Only a site closer than twice the cell's farthest corner can cut
   * it, so when that corner is far enough out for a site past `reach` to matter, the cut runs
   * again with a wider reach. With a packed box the first try almost always holds.
   * @param {Site[]} sites
   * @param {Map<string, number[]>} buckets
   * @param {number} i
   */
  const cellCorners = (sites, buckets, i) => {
    const s = sites[i]
    const { bx, by } = bucketOf(s.gx, s.gy)
    let reach = 2
    for (;;) {
      let corners = boxCorners()
      for (let dx = -reach; dx <= reach; dx++) {
        for (let dy = -reach; dy <= reach; dy++) {
          for (const j of buckets.get(cellKey(bx + dx, by + dy)) ?? []) {
            if (j !== i) corners = cutCell(corners, s, sites[j], j)
          }
        }
      }
      let far = 0
      for (const c of corners) far = Math.max(far, Math.hypot(c.gx - s.gx, c.gy - s.gy))
      const need = Math.ceil((2 * far) / gapMax)
      if (need <= reach) return corners
      reach = need
    }
  }

  /** A polygon's area. @param {Point[]} points */
  const polygonArea = (points) => {
    let twice = 0
    points.forEach((p, k) => {
      const q = points[(k + 1) % points.length]
      twice += p.gx * q.gy - q.gx * p.gy
    })
    return Math.abs(twice) / 2
  }

  /**
   * Every site's cell, and the neighbour pairs: two sites whose cells share an edge. Both cells
   * of a pair are checked, so a pair whose shared edge rounds to nothing on one side still
   * counts, with the longer of the two edges as its border.
   * @param {Site[]} sites
   * @param {Map<string, number[]>} buckets
   */
  const makeCells = (sites, buckets) => {
    /** @type {Map<string, NeighbourPair>} */
    const byPair = new Map()
    /** @type {Cell[]} */
    const cellList = sites.map((s, i) => {
      const corners = cellCorners(sites, buckets, i)
      let edge = false
      corners.forEach((c, k) => {
        const next = corners[(k + 1) % corners.length]
        const border = Math.hypot(next.gx - c.gx, next.gy - c.gy)
        if (border <= minEdge) return
        if (c.tag < 0) {
          edge = true
          return
        }
        const key = cellKey(Math.min(i, c.tag), Math.max(i, c.tag))
        const pair = byPair.get(key)
        if (pair && pair.border >= border) return
        byPair.set(key, {
          a: Math.min(i, c.tag),
          b: Math.max(i, c.tag),
          border,
          from: { gx: c.gx, gy: c.gy },
          to: { gx: next.gx, gy: next.gy },
        })
      })
      const points = corners.map((c) => ({ gx: c.gx, gy: c.gy }))
      return { site: i, points, neighbours: [], area: polygonArea(points), edge }
    })
    const all = [...byPair.values()]
    const thinPairs = all.filter((p) => p.border < thinBorder)
    const pairs = trimThin ? all.filter((p) => p.border >= thinBorder) : all
    for (const p of pairs) {
      cellList[p.a].neighbours.push({ site: p.b, border: p.border })
      cellList[p.b].neighbours.push({ site: p.a, border: p.border })
    }
    return { cellList, pairs, thinPairs, borders: all }
  }

  // =======================================================================
  // ============================== height =================================
  // =======================================================================
  // The height field is made after the cells, so it takes no rng numbers from the sites.

  /**
   * Each neighbour pair's slope (the height gap over the distance between its sites) and its
   * terrain: 'cut' over slopeCut, 'ledge' over slopeLedge, 'open' below. down is the low site.
   * @param {Site[]} sites
   * @param {number[]} heights a height per site
   * @param {NeighbourPair[]} pairs
   * @returns {TerrainPair[]}
   */
  const classifyPairs = (sites, heights, pairs) =>
    pairs.map((p) => {
      const length = Math.hypot(sites[p.b].gx - sites[p.a].gx, sites[p.b].gy - sites[p.a].gy)
      const slope = Math.abs(heights[p.a] - heights[p.b]) / length
      /** @type {Terrain} */
      let terrain = 'open'
      if (slope > slopeCut) terrain = 'cut'
      else if (slope > slopeLedge) terrain = 'ledge'
      const down = heights[p.a] < heights[p.b] ? p.a : p.b
      return { ...p, slope, terrain, down }
    })

  // =======================================================================
  // ============================== layers =================================
  // =======================================================================

  const cliffColor = '#fa5252'
  const ledgeColor = '#fab005'
  const openColor = 'rgba(105,219,124,0.75)'

  /** A field's value at a square every fieldStep over the box, as a heat layer. @param {(gx: number, gy: number) => number} valueAt */
  const fieldLayer = (valueAt) => {
    const points = []
    for (let gx = -boxHalfWidth; gx <= boxHalfWidth; gx += fieldStep) {
      for (let gy = -boxHalfHeight; gy <= boxHalfHeight; gy += fieldStep) {
        points.push({ gx, gy, value: round(valueAt(gx, gy), 2) })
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

  /** Each cell as a polygon, coloured by its area. @param {Cell[]} cellList */
  const cellsLayer = (cellList) => ({
    kind: 'polygons',
    shapes: cellList.map((c) => ({ points: c.points, value: round(c.area, 2) })),
    alpha: 0.45,
  })

  /** Each cell as a polygon, coloured by its site's height. @param {Cell[]} cellList @param {number[]} heights */
  const heightCellsLayer = (cellList, heights) => ({
    kind: 'polygons',
    shapes: cellList.map((c) => ({ points: c.points, value: round(heights[c.site], 2) })),
    alpha: 0.45,
  })

  /**
   * The shared border of each pair with this terrain, drawn thick so it reads as a wall or a ledge.
   * @param {TerrainPair[]} terrainPairs
   * @param {Terrain} terrain
   * @param {string} color
   */
  const terrainBordersLayer = (terrainPairs, terrain, color) => ({
    kind: 'lines',
    lines: terrainPairs.filter((p) => p.terrain === terrain).map((p) => ({ from: p.from, to: p.to })),
    color,
    width: 3,
  })

  /**
   * Each open link as a thin band from site to site, cut into heightLinkSteps pieces. A piece's
   * height is the blend of its two sites' heights at its middle, coloured in one hue: dark and dull
   * at the lowest site height, light and strong at the highest.
   * @param {Site[]} sites
   * @param {number[]} heights
   * @param {TerrainPair[]} terrainPairs
   */
  const heightLinksLayer = (sites, heights, terrainPairs) => {
    const lo = Math.min(...heights)
    const hi = Math.max(...heights)
    /** One hue, from heightLinkLow at the lowest site height to heightLinkHigh at the highest. @param {number} h */
    const colorOf = (h) => {
      const f = hi > lo ? (h - lo) / (hi - lo) : 0
      const s = heightLinkLow.saturation + f * (heightLinkHigh.saturation - heightLinkLow.saturation)
      const l = heightLinkLow.lightness + f * (heightLinkHigh.lightness - heightLinkLow.lightness)
      return `hsl(${heightLinkHue}, ${Math.round(s)}%, ${Math.round(l)}%)`
    }
    const half = heightLinkWidth / 2
    /** @type {{ points: Point[], color: string }[]} */
    const shapes = []
    for (const p of terrainPairs) {
      if (p.terrain !== 'open') continue
      const a = sites[p.a]
      const b = sites[p.b]
      const length = Math.hypot(b.gx - a.gx, b.gy - a.gy) || 1
      // A step across the band, square to the link.
      const sx = (-(b.gy - a.gy) / length) * half
      const sy = ((b.gx - a.gx) / length) * half
      for (let k = 0; k < heightLinkSteps; k++) {
        const t0 = k / heightLinkSteps
        const t1 = (k + 1) / heightLinkSteps
        const x0 = a.gx + t0 * (b.gx - a.gx)
        const y0 = a.gy + t0 * (b.gy - a.gy)
        const x1 = a.gx + t1 * (b.gx - a.gx)
        const y1 = a.gy + t1 * (b.gy - a.gy)
        const tMid = (t0 + t1) / 2
        const h = heights[p.a] + tMid * (heights[p.b] - heights[p.a])
        shapes.push({
          points: [
            { gx: x0 + sx, gy: y0 + sy },
            { gx: x1 + sx, gy: y1 + sy },
            { gx: x1 - sx, gy: y1 - sy },
            { gx: x0 - sx, gy: y0 - sy },
          ],
          color: colorOf(h),
        })
      }
    }
    return { kind: 'polygons', shapes, alpha: heightLinkAlpha }
  }

  /** The edge each neighbour pair shares. @param {NeighbourPair[]} pairs */
  const bordersLayer = (pairs) => ({
    kind: 'lines',
    lines: pairs.map((p) => ({ from: p.from, to: p.to })),
    color: '#ced4da',
    width: 1,
  })

  /**
   * A line from site to site for each neighbour pair: where a link may go.
   * @param {Site[]} sites
   * @param {NeighbourPair[]} pairs
   * @param {string} color
   * @param {number} width
   */
  const neighboursLayer = (sites, pairs, color, width) => ({
    kind: 'lines',
    lines: pairs.map((p) => ({
      from: { gx: sites[p.a].gx, gy: sites[p.a].gy },
      to: { gx: sites[p.b].gx, gy: sites[p.b].gy },
    })),
    color,
    width,
  })

  // =======================================================================
  // ============================== actions ================================
  // =======================================================================

  // 1. Sites: the gap field, then the Poisson disc. Each kept point becomes a 'site' node.
  const gapField = makeGapField()
  /** @param {number} gx @param {number} gy */
  const gapAt = (gx, gy) => gapMin + (gapMax - gapMin) * gapField(gx, gy)
  const { sites, buckets } = placeSites(gapAt)
  const siteNodes = sites.map((s) => addNode('site', { gx: round(s.gx, 3), gy: round(s.gy, 3), gap: round(s.gap, 2) }))

  // 2. Cells: each site's cell and the neighbour pairs. The pairs stay in this script as a list
  //    (and a layer to look at), so the graph has no links until rooms and halls are placed.
  const { cellList, pairs, thinPairs, borders } = makeCells(sites, buckets)
  cellList.forEach((c, i) => {
    siteNodes[i].props.area = round(c.area, 2)
    siteNodes[i].props.exits = c.neighbours.length
    siteNodes[i].props.edge = c.edge
  })

  // 3. Height: a second noise field, sampled at each site. Each pair's slope makes it open, a
  //    ledge (one way, high to low) or cut. The terrain pairs stay a script list, like pairs.
  const heightNoise = noiseSum(heightNoiseScale, heightNoiseOctaves)
  /** @param {number} gx @param {number} gy */
  const heightAt = (gx, gy) => heightScale * heightNoise(gx, gy)
  const heights = sites.map((s) => heightAt(s.gx, s.gy))
  const terrainPairs = classifyPairs(sites, heights, pairs)
  siteNodes.forEach((n, i) => {
    n.props.height = round(heights[i], 2)
  })
  // Every neighbour pair becomes a link, so the graph holds the whole board:
  //   open:  walkable both ways, undirected, label 'open'
  //   ledge: walkable one way, directed from the high site down to the low site, label 'ledge'
  //   cut:   not walkable, undirected, label 'cliff'. It stays in the graph so a later step can
  //          still see the two sites are neighbours. Anything that walks links must skip 'cliff'.
  for (const p of terrainPairs) {
    /** @type {Link} */
    let link
    if (p.terrain === 'ledge') {
      const high = p.down === p.a ? p.b : p.a
      link = addLink(siteNodes[high], siteNodes[p.down], 'ledge', true)
    } else {
      link = addLink(siteNodes[p.a], siteNodes[p.b], p.terrain === 'cut' ? 'cliff' : 'open', false)
    }
    link.props.slope = round(p.slope, 2)
  }

  showLayer('gap field', fieldLayer(gapAt))
  showLayer('height', fieldLayer(heightAt))
  showLayer('cells', cellsLayer(cellList))
  showLayer('height cells', heightCellsLayer(cellList, heights))
  showLayer('cell borders', bordersLayer(borders))
  showLayer('gap circles', gapCirclesLayer(sites))
  showLayer('neighbours', neighboursLayer(sites, pairs, 'rgba(233,236,239,0.45)', 1))
  showLayer('thin neighbours', neighboursLayer(sites, thinPairs, '#4dabf7', 2))
  showLayer(
    'open links',
    neighboursLayer(
      sites,
      terrainPairs.filter((p) => p.terrain === 'open'),
      openColor,
      1.5,
    ),
  )
  showLayer('open links by height', heightLinksLayer(sites, heights, terrainPairs))
  showLayer('ledges', terrainBordersLayer(terrainPairs, 'ledge', ledgeColor))
  showLayer('cliffs', terrainBordersLayer(terrainPairs, 'cut', cliffColor))
  showLayer('box', boxLayer())

  const inside = cellList.filter((c) => !c.edge)
  const areas = inside.map((c) => c.area)
  const exitCounts = inside.map((c) => c.neighbours.length)
  const thinNote = trimThin
    ? `${thinPairs.length} thin pairs under ${thinBorder} trimmed`
    : `${thinPairs.length} of them thin (under ${thinBorder})`
  console.log(
    `${sites.length} sites from ${siteTries} tries | gap ${gapMin} to ${gapMax}, rule '${GAP_RULE}' | closest pair: ${closestPair(sites, buckets).toFixed(3)} | box ${boxHalfWidth * 2} x ${boxHalfHeight * 2}`,
  )
  console.log(
    `${cellList.length} cells, ${cellList.length - inside.length} on the box edge | inside cells: area ${Math.min(...areas).toFixed(2)} to ${Math.max(...areas).toFixed(2)}, exits ${Math.min(...exitCounts)} to ${Math.max(...exitCounts)} | ${pairs.length} neighbour pairs, ${thinNote}`,
  )
  /** @param {Terrain} terrain */
  const terrainCount = (terrain) => terrainPairs.filter((p) => p.terrain === terrain).length
  const slopes = terrainPairs.map((p) => p.slope).sort((x, y) => x - y)
  const medianSlope = slopes[Math.floor(slopes.length / 2)] ?? 0
  console.log(
    `terrain: ${terrainCount('open')} open, ${terrainCount('ledge')} ledges (slope over ${slopeLedge}), ${terrainCount('cut')} cut (over ${slopeCut}) | slope ${(slopes[0] ?? 0).toFixed(2)} to ${(slopes[slopes.length - 1] ?? 0).toFixed(2)}, median ${medianSlope.toFixed(2)} | height ${Math.min(...heights).toFixed(2)} to ${Math.max(...heights).toFixed(2)}`,
  )
  console.log('nodes:', graph.nodes.length, '| links:', graph.edges.length)
}
