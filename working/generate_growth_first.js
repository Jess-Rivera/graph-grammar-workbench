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
//   2. Cells: each site's Voronoi cell, cut from the box by the halfway line to each
//      nearby site, and the neighbour pairs (two cells that share an edge). Sites and
//      pairs are layers, not nodes.
//   3. Story roll: the length combo and the story, before growth, so the story sets the
//      loop the sim must grow.
//   4. Fungal sim (working/docs/fungal-sim.md): spores grow colonies along the pairs
//      until a loop fits the story. The loop freezes, then bufferTurns more turns grow
//      the rest of the map around it.
//   5. Graph: each live cell becomes a node and each live link a link.
//   6. Prune: a corridor at the end of a branch leads nowhere, so it goes.
//   7. Dead ends: a branch off a loop keeps at most deadEndRooms rooms, then step 6 runs
//      again for the corridors the cut leaves at the ends.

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
 * @typedef {{ nutrient: number, owner: number, depth: number, order: number, tip: boolean, frozen: boolean, sealed: boolean, turn: number }} SimCell A cell in the sim. owner is the colony, or -1 when empty. depth is steps from the mother when it grew. order is 0 for a trunk, 1 for its branch, and so on. sealed is the gym: nothing links to it but Goal.
 * @typedef {{ a: number, b: number, label: string, low: number, frozen: boolean }} SimLink A live link between neighbour cells a and b. low counts the turns in a row its flow sat at or under flowMin.
 * @typedef {{ id: number, mother: number, pool: number, sent: number, reach: number[] }} Colony reach is the board steps from the mother to every cell, for the spore spacing.
 * @typedef {{ start: number, goal: number, gym: number, a: number[], b: number[], aRooms: number, bRooms: number }} Skeleton The frozen loop. a and b are the cells between Start and Goal on each arc, in order from Start.
 */

// =======================================================================
// ============================== settings ===============================
// =======================================================================

// Box: the map spans -boxHalfWidth to boxHalfWidth across and -boxHalfHeight to boxHalfHeight
// up. A stand-in until map size from gym and loop is settled.
const boxHalfWidth = 14
const boxHalfHeight = 14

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
// Neighbour pairs whose shared border is shorter than this are thin. They show in the
// 'thin neighbours' layer.
const thinBorder = 0.25
// true: thin pairs are not neighbours (left out of pairs and of each cell's exits).
// false: they stay neighbours like any other pair.
const trimThin = true

// =======================================================================
// ============================== map targets ============================
// =======================================================================
// From working/docs/map-timing.md. gymMap 1 to 8 are loop 1's maps. 9 is the Elite Four map, one
// step past gym 8 on the same ramp.
const gymMap = 1
// ramp is 0 at gym 1 and 1 at gym 8. Each target runs from its gym 1 value to its gym 8 value.
const ramp = (gymMap - 1) / 7
/** A value on the ramp, rounded. @param {number} atGym1 @param {number} atGym8 */
const onRamp = (atGym1, atGym8) => Math.round(atGym1 + ramp * (atGym8 - atGym1))
const routeMin = onRamp(6, 10) // rooms on the shortest arc (the fighter's route)
const roomTarget = onRamp(20, 32) // rooms on the whole map (the runner's count). Reported, not enforced.
const bufferTurns = onRamp(4, 8) // PLACEHOLDER. Turns the sim runs after the loop freezes.

// Length roll and story roll, copied from generate_loop_first.js. Rolled before growth.
const LENGTH_COMBOS = [
  { name: 'LL', a: 'long', b: 'long', weight: 6 },
  { name: 'LS', a: 'long', b: 'short', weight: 6 },
  { name: 'SS', a: 'short', b: 'short', weight: 4 },
]
/** @type {Record<string, { name: string, weight: number }[]>} */
const STORIES = {
  LL: [
    { name: 'brawnOrBrain', weight: 1 },
    { name: 'hub', weight: 1 },
  ],
  LS: [
    { name: 'hiddenShortcut', weight: 1 },
    { name: 'extremeDanger', weight: 1 },
    { name: 'lockKey', weight: 1 },
    { name: 'redHerringBoss', weight: 1 },
    { name: 'oneWayShortcut', weight: 1 },
  ],
  SS: [
    { name: 'openField', weight: 1 },
    { name: 'puzzleChase', weight: 1 },
    { name: 'simpleLockKey', weight: 1 },
  ],
}
// PLACEHOLDER. A short arc has routeMin to routeMin + longExtra - 1 rooms; a long arc has
// routeMin + longExtra or more.
const longExtra = 2

// =======================================================================
// ============================== fungal sim =============================
// =======================================================================
// Every number marked PLACEHOLDER is a first guess to tune on the canvas.

// Nutrient field: noise over the box, in whole numbers. A tip only grows while a cell's nutrient
// is more than its steps from the mother, so nutrientMax sets how far a colony reaches.
const nutrientMin = 4 // PLACEHOLDER
const nutrientMax = 14 // PLACEHOLDER
const nutrientNoiseScale = 6 // map units across one patch in the first octave
const nutrientNoiseOctaves = 2

const sporeCount = 4 // PLACEHOLDER. Spores per map. Each lands on a cell off the box edge.
const sporeSpacing = 4 // PLACEHOLDER. The fewest steps over the pairs between two spores.
const startPool = 4 // PLACEHOLDER. Each mother's pool before her colony feeds.

// Who takes nutrient each turn: 'all' (every colony cell with nutrient left) or 'tips' (tips only,
// and a mother is a tip until she first grows). Open in fungal-sim.md.
/** @type {'all' | 'tips'} */
const ABSORB = 'all'
// What one grown cell costs the pool: 'flat' (1) or 'distance' (its steps from the mother).
/** @type {'flat' | 'distance'} */
const COST_RULE = 'flat'

// growthValue = nutrient - steps from mother - crowd * (own cells next to the target).
const crowd = 0.5 // PLACEHOLDER. Hyphae avoid their own colony, so colonies spread instead of blobbing.
// A tip on a cell with this much nutrient or more forks into up to forkMax neighbours. Below it,
// the tip takes one step. Rich ground branches, poor ground explores.
const branchAt = 7 // PLACEHOLDER
const forkMax = 2
// The chance a tip grows on a turn, by order: trunk, branch, branch of a branch. From the
// 100 : 62 : 26 extension rates of leading hyphae and their branches.
const ORDER_GROW = [1, 0.62, 0.26]

// Contact. A link that closes a ring of fewer than loopMin cells never forms.
const loopMin = 12 // PLACEHOLDER
const selfFuseChance = 1 // PLACEHOLDER. A tip touching its own colony, far enough back, fuses.
// A tip touching another colony rolls once by weight. Replace weighs replaceWeight for each point
// of strength the tip's colony has over the other past closeBand, so a close match never replaces.
const fuseWeight = 1 // PLACEHOLDER
const deadlockWeight = 1 // PLACEHOLDER
const replaceWeight = 0.25 // PLACEHOLDER
const closeBand = 2

// Starve: a tip on an empty cell whose upstream cell is empty too dies. Open in fungal-sim.md
// against flow die-off alone.
const starveTips = false
// Flow: each cell sends what it took plus what reached it toward the nearest mother, split over
// every linked cell that is not farther. A link whose flow stays at or under flowMin for rotTurns
// turns in a row rots. rotTurns 2 lets a new tip feed once before its link is judged.
const flowMin = 0
const rotTurns = 2

// After the freeze. Frozen cells and links cannot die or change.
// Which frozen cells sprout tips: 'tips' (only the ones that were tips) or 'any' (every one).
/** @type {'tips' | 'any'} */
const SPROUT_FROM = 'any'
// A new link is blocked when it gives a cell a shorter way to Goal ('goal') or to Goal or Start ('both').
/** @type {'goal' | 'both'} */
const SHORTCUT_TO = 'goal'

const turnMax = 80 // a try that has no loop by this turn is thrown away
const redoMax = 5 // tries per map; the last one stays either way
const skeletonTries = 200 // Start and Goal pairs checked each turn, at most
// Stop after this many turns, to watch growth on the canvas. 0 runs the full sim.
const growSteps = 0
// The most rooms a dead end may hold, counted out from the loop it hangs off. The gym counts as
// a room, so it always stays.
const deadEndRooms = 2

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
  // ============================== noise ==================================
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
   * A noise field: Perlin octaves, stretched so the lowest spot in the box is 0 and the highest
   * is 1. The lowest and highest come from a sample every fieldStep; a spot between samples can
   * land a little outside, so the result is clamped to 0..1. The gap field and the nutrient field
   * both use it.
   * @param {number} scale map units across one patch in the first octave
   * @param {number} octaveCount each octave is half the size and half the strength of the one before
   */
  const makeNoiseField = (scale, octaveCount) => {
    /** @type {{ noise: (gx: number, gy: number) => number, strength: number }[]} */
    const octaves = []
    for (let o = 0; o < octaveCount; o++) {
      octaves.push({ noise: perlinOctave(scale / 2 ** o), strength: 0.5 ** o })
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
  // ============================== fungal sim =============================
  // =======================================================================
  // Spores land on cells, and each grows a colony along the neighbour pairs. The rules are in
  // working/docs/fungal-sim.md. One turn runs:
  //   order, feed, grow, contact, starve, flow, rot, and then the story check.
  // When the check finds a loop that fits the story, the loop freezes, and the sim runs
  // bufferTurns more turns around it.

  /** The key for a pair of cells, smaller index first: the same keys makeCells uses. @param {number} a @param {number} b */
  const pairKey = (a, b) => cellKey(Math.min(a, b), Math.max(a, b))

  /**
   * Steps from the nearest `from` cell to every cell, walking to the cells next(i) gives. Infinity
   * where none reach. A queue loop: each cell is walked once, nearest first.
   * @param {number} count
   * @param {number[]} from
   * @param {(i: number) => number[]} next
   */
  const stepsFrom = (count, from, next) => {
    const steps = new Array(count).fill(Infinity)
    /** @type {number[]} */
    const queue = []
    for (const i of from) {
      if (steps[i] !== Infinity) continue
      steps[i] = 0
      queue.push(i)
    }
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q]
      for (const j of next(i)) {
        if (steps[j] !== Infinity) continue
        steps[j] = steps[i] + 1
        queue.push(j)
      }
    }
    return steps
  }

  /**
   * Each cell's starting nutrient: a noise field stretched to nutrientMin..nutrientMax, in whole numbers.
   * @param {Site[]} sites
   */
  const makeNutrients = (sites) => {
    const field = makeNoiseField(nutrientNoiseScale, nutrientNoiseOctaves)
    return sites.map((s) => Math.round(nutrientMin + (nutrientMax - nutrientMin) * field(s.gx, s.gy)))
  }

  /**
   * One try of the sim: spores, then turns until the loop freezes and bufferTurns more pass, or
   * until turnMax. Returns the cells, the live links, and the frozen loop (null when none fit).
   * @param {number[][]} adj each cell's neighbour cells (the pairs)
   * @param {number[]} nutrients each cell's starting nutrient
   * @param {number[]} inside the cells a spore may land on
   * @param {{ a: string, b: string }} combo the arc kinds the story needs
   */
  const runSim = (adj, nutrients, inside, combo) => {
    const count = adj.length
    /** @type {SimCell[]} */
    const cell = nutrients.map((n) => ({
      nutrient: n,
      owner: -1,
      depth: 0,
      order: 0,
      tip: false,
      frozen: false,
      sealed: false,
      turn: -1,
    }))
    /** Live links by pairKey. @type {Map<string, SimLink>} */
    const linkMap = new Map()
    /** @type {Colony[]} */
    const colonies = []
    /** Pairs of touching cells that already rolled contact, so each pair rolls once. */
    const rolled = new Set()
    /** Pairs where two colonies deadlocked. @type {string[]} */
    const walls = []
    const counts = { fusions: 0, deadlocks: 0, takes: 0, blocked: 0 }
    /** @type {Skeleton | null} */
    let skeleton = null
    let turn = 0
    let frozenAt = -1

    /** The cells linked to cell i. @param {number} i */
    const linksOf = (i) => adj[i].filter((j) => linkMap.has(pairKey(i, j)))
    /** @param {number} a @param {number} b @param {string} label */
    const addSimLink = (a, b, label) => linkMap.set(pairKey(a, b), { a, b, label, low: 0, frozen: false })
    /**
     * Steps over live links from the nearest `from` cell, never through a cell in `blocked`.
     * @param {number[]} from
     * @param {Set<number>} [blocked]
     */
    const netSteps = (from, blocked) => stepsFrom(count, from, (i) => linksOf(i).filter((j) => !blocked?.has(j)))
    /** True when cell i is a colony's mother. @param {number} i */
    const isMother = (i) => colonies.some((c) => c.mother === i)
    /** A cell dies: it loses its links and its colony. Frozen cells never die. @param {number} i */
    const kill = (i) => {
      if (cell[i].frozen) return
      for (const j of linksOf(i)) linkMap.delete(pairKey(i, j))
      cell[i].owner = -1
      cell[i].tip = false
    }
    /** A mother's strength: what her colony sent last turn plus the nutrient in her own cell. @param {Colony} c */
    const strength = (c) => c.sent + cell[c.mother].nutrient

    // ---- spores ----
    for (const i of shuffle(inside)) {
      if (colonies.length >= sporeCount) break
      if (colonies.some((c) => c.reach[i] < sporeSpacing)) continue
      cell[i] = { ...cell[i], owner: colonies.length, depth: 0, order: 0, tip: true, turn: 0 }
      colonies.push({
        id: colonies.length,
        mother: i,
        pool: startPool,
        sent: 0,
        reach: stepsFrom(count, [i], (j) => adj[j]),
      })
    }

    // ---- 0. order: a weighted roll, the weight being each mother's strength ----
    const turnOrder = () => {
      const left = [...colonies]
      /** @type {Colony[]} */
      const order = []
      while (left.length > 0) {
        const c = pick(
          left.map((m) => Math.max(strength(m), 0.001)),
          left,
        )
        order.push(c)
        left.splice(left.indexOf(c), 1)
      }
      return order
    }

    // ---- 1. feed: each feeding cell moves 1 nutrient from its cell to its mother's pool ----
    const feed = () => {
      const intake = new Array(count).fill(0)
      for (const c of colonies) c.sent = 0
      cell.forEach((k, i) => {
        if (k.owner < 0 || k.nutrient <= 0) return
        if (ABSORB === 'tips' && !k.tip) return
        k.nutrient--
        intake[i] = 1
        colonies[k.owner].pool++
        colonies[k.owner].sent++
      })
      return intake
    }

    // ---- 2. grow ----
    /** growthValue for tip t pushing into empty cell j. @param {number} t @param {number} j */
    const growthValue = (t, j) => {
      let own = 0
      for (const m of adj[j]) if (m !== t && cell[m].owner === cell[t].owner) own++
      return cell[j].nutrient - (cell[t].depth + 1) - crowd * own
    }
    /** What tip t pays to grow one cell. @param {number} t */
    const costOf = (t) => (COST_RULE === 'distance' ? cell[t].depth + 1 : 1)

    /** A colony's tips grow, trunks first, while its pool pays. @param {Colony} c */
    const grow = (c) => {
      const tips = []
      for (let i = 0; i < count; i++) if (cell[i].owner === c.id && cell[i].tip) tips.push(i)
      tips.sort((x, y) => cell[x].order - cell[y].order)
      for (const t of tips) {
        const k = cell[t]
        if (!chance(ORDER_GROW[Math.min(k.order, ORDER_GROW.length - 1)])) continue
        // Shuffled first, so the sort leaves ties in a random order.
        const options = shuffle(adj[t].filter((j) => cell[j].owner < 0 && !cell[j].sealed))
          .map((j) => ({ j, value: growthValue(t, j) }))
          .filter((o) => o.value > 0)
        options.sort((x, y) => y.value - x.value)
        if (options.length === 0) continue
        const forks = k.nutrient >= branchAt ? Math.min(forkMax, options.length) : 1
        for (let f = 0; f < forks; f++) {
          const cost = costOf(t)
          if (c.pool < cost) return
          c.pool -= cost
          const j = options[f].j
          // The first fork carries the trunk on; the others are branches, one order down.
          cell[j] = {
            ...cell[j],
            owner: c.id,
            depth: k.depth + 1,
            order: f === 0 ? k.order : k.order + 1,
            tip: true,
            turn,
          }
          addSimLink(t, j, 'tendril')
          k.tip = false
        }
      }
    }

    // ---- 3. contact ----
    /**
     * True when a new link u-v gives some cell a shorter way to Goal (or to Start too, by
     * SHORTCUT_TO). Only checked once the loop is frozen. A cell gets a shorter way only when the
     * two ends' steps differ by 2 or more.
     * @param {number} u @param {number} v
     */
    const makesShortcut = (u, v) => {
      if (!skeleton) return false
      /** @param {number} from */
      const shorter = (from) => {
        const steps = netSteps([from])
        return Number.isFinite(steps[u]) && Number.isFinite(steps[v]) && Math.abs(steps[u] - steps[v]) > 1
      }
      return shorter(skeleton.goal) || (SHORTCUT_TO === 'both' && shorter(skeleton.start))
    }

    /** Steps from a to b over live links, looking no farther than loopMin. Infinity past that. @param {number} a @param {number} b */
    const stepsBetween = (a, b) => {
      const seen = new Map([[a, 0]])
      const queue = [a]
      for (let q = 0; q < queue.length; q++) {
        const i = queue[q]
        const d = seen.get(i) ?? 0
        if (i === b) return d
        if (d >= loopMin) continue
        for (const j of linksOf(i)) {
          if (seen.has(j)) continue
          seen.set(j, d + 1)
          queue.push(j)
        }
      }
      return Infinity
    }

    /** Link tip t to cell j, unless that is a shortcut. Both tips stop. @param {number} t @param {number} j */
    const fuse = (t, j) => {
      if (makesShortcut(t, j)) {
        counts.blocked++
        return false
      }
      addSimLink(t, j, 'fuse')
      cell[t].tip = false
      cell[j].tip = false
      counts.fusions++
      return true
    }

    /**
     * Tip t's colony takes cell j: j drops its old links, then joins as a new tip off t. Cutting j
     * loose first means the new link can never be a shortcut.
     * @param {number} t @param {number} j
     */
    const take = (t, j) => {
      for (const m of linksOf(j)) linkMap.delete(pairKey(j, m))
      const k = cell[t]
      cell[j] = { ...cell[j], owner: k.owner, depth: k.depth + 1, order: k.order + 1, tip: true, turn }
      addSimLink(t, j, 'tendril')
      k.tip = false
      counts.takes++
    }

    /** Tip t touches cell j. Returns true when something happened, so t stops for this turn. @param {number} t @param {number} j */
    const meet = (t, j) => {
      const key = pairKey(t, j)
      const ring = stepsBetween(t, j) + 1 // cells in the ring a link here would close
      if (cell[j].owner === cell[t].owner) {
        if (ring < loopMin) return false
        rolled.add(key)
        return chance(selfFuseChance) && fuse(t, j)
      }
      rolled.add(key)
      const attacker = colonies[cell[t].owner]
      const defender = colonies[cell[j].owner]
      const canTake = !cell[j].frozen && j !== defender.mother
      const lead = strength(attacker) - strength(defender) - closeBand
      const outcome = pick(
        [ring >= loopMin ? fuseWeight : 0, deadlockWeight, canTake ? replaceWeight * Math.max(0, lead) : 0],
        ['fuse', 'deadlock', 'replace'],
      )
      if (outcome === 'fuse') return fuse(t, j)
      if (outcome === 'replace') {
        take(t, j)
        return true
      }
      walls.push(key)
      counts.deadlocks++
      return true
    }

    /** @param {Colony[]} order */
    const contact = (order) => {
      for (const c of order) {
        const tips = []
        for (let i = 0; i < count; i++) if (cell[i].owner === c.id && cell[i].tip) tips.push(i)
        for (const t of tips) {
          if (!cell[t].tip || cell[t].owner !== c.id) continue
          for (const j of shuffle(adj[t])) {
            const m = cell[j]
            if (m.owner < 0 || m.sealed) continue
            const key = pairKey(t, j)
            if (linkMap.has(key) || rolled.has(key)) continue
            if (meet(t, j)) break
          }
        }
      }
    }

    // ---- 4. starve ----
    const starve = () => {
      if (!starveTips) return
      for (let i = 0; i < count; i++) {
        const k = cell[i]
        if (!k.tip || k.frozen || k.owner < 0 || k.nutrient > 0 || isMother(i)) continue
        const up = linksOf(i)
        if (up.length === 1 && cell[up[0]].nutrient === 0) kill(i)
      }
    }

    // ---- 5. flow ----
    /**
     * The food each link carries this turn. Each cell sends what it took plus what reached it to
     * every linked cell that is not farther from a mother, in equal shares. Of two cells the same
     * steps out, the lower index counts as one step farther, so it sends to the higher one.
     * Mothers keep what reaches them.
     * @param {number[]} intake
     */
    const flowOf = (intake) => {
      const steps = netSteps(colonies.map((c) => c.mother))
      const order = []
      for (let i = 0; i < count; i++) if (cell[i].owner >= 0 && Number.isFinite(steps[i])) order.push(i)
      // Farthest first; of two the same steps out, the lower index first, since it sends to the higher.
      order.sort((x, y) => steps[y] - steps[x] || x - y)
      const inflow = new Array(count).fill(0)
      /** @type {Map<string, number>} */
      const flow = new Map()
      for (const i of order) {
        if (steps[i] === 0) continue
        const nearer = linksOf(i).filter((j) => steps[j] < steps[i] || (steps[j] === steps[i] && j > i))
        const share = (intake[i] + inflow[i]) / nearer.length
        for (const j of nearer) {
          inflow[j] += share
          const key = pairKey(i, j)
          flow.set(key, (flow.get(key) ?? 0) + share)
        }
      }
      return flow
    }

    // ---- 6. rot ----
    /** @param {Map<string, number>} flow */
    const rot = (flow) => {
      for (const [key, l] of linkMap) {
        if (l.frozen) continue
        if ((flow.get(key) ?? 0) <= flowMin) l.low++
        else l.low = 0
        if (l.low >= rotTurns) linkMap.delete(key)
      }
      // A cell that no mother and no frozen cell can reach is cut off, and dies.
      const anchors = colonies.map((c) => c.mother)
      cell.forEach((k, i) => {
        if (k.frozen) anchors.push(i)
      })
      const reach = netSteps(anchors)
      cell.forEach((k, i) => {
        if (k.owner >= 0 && !Number.isFinite(reach[i])) kill(i)
      })
      // A cell left at the end of a branch becomes its tip again.
      cell.forEach((k, i) => {
        if (k.owner >= 0 && !k.tip && !k.sealed && !isMother(i) && linksOf(i).length === 1) k.tip = true
      })
    }

    // ---- 7. story check ----
    const longMin = routeMin + longExtra
    /** An arc's kind by its rooms: 'long', 'short', or '' when it is too short for either. @param {number} rooms */
    const kindOf = (rooms) => (rooms >= longMin ? 'long' : rooms >= routeMin ? 'short' : '')
    /** Rooms are the mother and every 2nd cell out from her. @param {number} i */
    const isRoom = (i) => cell[i].depth % 2 === 0

    /**
     * A loop that fits the combo, or null. Each pair of rooms far enough apart is a candidate
     * Start and Goal. The short arc is the shortest way between them. The long arc is the shortest
     * way that touches no cell of the short arc and no cell linked to one, so no link joins the two
     * arcs. A candidate passes when the arcs have the combo's kinds, nothing but the long arc is
     * shorter than the long arc, and Goal has an empty cell beside it for the gym.
     */
    const findSkeleton = () => {
      /** @type {number[]} */
      const roomList = []
      for (let i = 0; i < count; i++) if (cell[i].owner >= 0 && !cell[i].sealed && isRoom(i)) roomList.push(i)
      // A short arc of routeMin rooms needs at least 2 * routeMin - 1 cells between its ends.
      /** @type {[number, number][]} */
      const pairList = []
      for (const s of roomList) {
        const steps = netSteps([s])
        for (const g of roomList)
          if (g > s && Number.isFinite(steps[g]) && steps[g] >= 2 * routeMin) pairList.push([s, g])
      }

      /**
       * The cells on the shortest way from a to b over live links, a and b left out, or null when
       * there is none. The way never steps on a cell in `blocked`.
       * @param {number} a @param {number} b @param {Set<number>} blocked
       */
      const between = (a, b, blocked) => {
        const prev = new Map([[a, -1]])
        const queue = [a]
        for (let q = 0; q < queue.length && !prev.has(b); q++) {
          for (const j of linksOf(queue[q])) {
            if (prev.has(j) || (blocked.has(j) && j !== b)) continue
            prev.set(j, queue[q])
            queue.push(j)
          }
        }
        if (!prev.has(b)) return null
        /** @type {number[]} */
        const out = []
        for (let i = prev.get(b) ?? -1; i !== a; i = prev.get(i) ?? -1) out.unshift(i)
        return out
      }

      for (const [s, g] of shuffle(pairList).slice(0, skeletonTries)) {
        const short = between(s, g, new Set())
        if (!short || kindOf(short.filter(isRoom).length) === '') continue
        const near = new Set(short)
        for (const i of short) for (const j of linksOf(i)) if (j !== s && j !== g) near.add(j)
        const long = between(s, g, near)
        if (!long) continue
        if (netSteps([s], new Set(short))[g] < long.length + 1) continue
        const shortKind = kindOf(short.filter(isRoom).length)
        const longKind = kindOf(long.filter(isRoom).length)
        if (!((shortKind === combo.a && longKind === combo.b) || (shortKind === combo.b && longKind === combo.a)))
          continue
        // Either end of the pair may be Goal.
        for (const [start, goal, one, two] of /** @type {[number, number, number[], number[]][]} */ ([
          [s, g, short, long],
          [g, s, [...short].reverse(), [...long].reverse()],
        ])) {
          const gym = shuffle(adj[goal].filter((j) => cell[j].owner < 0 && !cell[j].sealed))[0]
          if (gym === undefined) continue
          // A takes the arc of combo.a's kind; when both arcs are the same kind, a coin decides.
          const kindOne = kindOf(one.filter(isRoom).length)
          const kindTwo = kindOf(two.filter(isRoom).length)
          const oneIsA = kindOne !== kindTwo ? kindOne === combo.a : chance(0.5)
          const a = oneIsA ? one : two
          const b = oneIsA ? two : one
          return { start, goal, gym, a, b, aRooms: a.filter(isRoom).length, bRooms: b.filter(isRoom).length }
        }
      }
      return null
    }

    /** Freeze the loop and place the gym off Goal. @param {Skeleton} sk */
    const freeze = (sk) => {
      for (const [arc, side] of /** @type {[number[], string][]} */ ([
        [sk.a, 'A'],
        [sk.b, 'B'],
      ])) {
        const route = [sk.start, ...arc, sk.goal]
        route.forEach((i, k) => {
          cell[i].frozen = true
          if (SPROUT_FROM === 'any' && i !== sk.goal) {
            cell[i].tip = true
            cell[i].order = Math.max(cell[i].order, 1)
          }
          if (k === route.length - 1) return
          const l = linkMap.get(pairKey(i, route[k + 1]))
          if (!l) throw new Error(`freeze: no link between cells ${i} and ${route[k + 1]}`)
          l.frozen = true
          l.label = `route${side}`
        })
      }
      const g = cell[sk.goal]
      cell[sk.gym] = {
        ...cell[sk.gym],
        owner: g.owner,
        depth: g.depth + 1,
        order: 0,
        tip: false,
        frozen: true,
        sealed: true,
        turn,
      }
      addSimLink(sk.goal, sk.gym, 'Gym')
      const gymLink = linkMap.get(pairKey(sk.goal, sk.gym))
      if (gymLink) gymLink.frozen = true
    }

    // ---- turns ----
    while (turn < turnMax) {
      turn++
      const order = turnOrder()
      const intake = feed()
      for (const c of order) grow(c)
      contact(order)
      starve()
      rot(flowOf(intake))
      if (!skeleton) {
        skeleton = findSkeleton()
        if (skeleton) {
          freeze(skeleton)
          frozenAt = turn
        }
      } else if (turn - frozenAt >= bufferTurns) break
      if (growSteps > 0 && turn >= growSteps) break
    }
    return { cell, linkMap, colonies, skeleton, walls, counts, turn, frozenAt }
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

  /** Each cell as a polygon, coloured by its area. @param {Cell[]} cellList */
  const cellsLayer = (cellList) => ({
    kind: 'polygons',
    shapes: cellList.map((c) => ({ points: c.points, value: round(c.area, 2) })),
  })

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

  /** Each site as a dot, coloured by its gap. Sites are a layer, not nodes. @param {Site[]} sites */
  const sitesLayer = (sites) => ({
    kind: 'heat',
    points: sites.map((s) => ({ gx: s.gx, gy: s.gy, value: round(s.gap, 2) })),
  })

  /**
   * Cells coloured by a number each. A cell whose value is null is left out.
   * @param {Cell[]} cellList
   * @param {(i: number) => number | null} valueOf
   */
  const cellValuesLayer = (cellList, valueOf) => ({
    kind: 'polygons',
    shapes: cellList.flatMap((c, i) => {
      const value = valueOf(i)
      return value === null ? [] : [{ points: c.points, value }]
    }),
  })

  /** Colony colours, by colony number. */
  const COLONY_COLORS = ['#ff8787', '#74c0fc', '#8ce99a', '#ffd43b', '#da77f2', '#ffa94d', '#63e6be', '#adb5bd']

  /** Each live cell in its colony's colour. @param {Cell[]} cellList @param {SimCell[]} simCells */
  const coloniesLayer = (cellList, simCells) => ({
    kind: 'polygons',
    shapes: cellList.flatMap((c, i) => {
      const owner = simCells[i].owner
      return owner < 0 ? [] : [{ points: c.points, color: COLONY_COLORS[owner % COLONY_COLORS.length] }]
    }),
    stroke: 'rgba(0,0,0,0.25)',
  })

  /**
   * The borders where two colonies deadlocked.
   * @param {NeighbourPair[]} borderList
   * @param {string[]} walls pair keys
   */
  const wallsLayer = (borderList, walls) => {
    const byKey = new Map(borderList.map((p) => [cellKey(p.a, p.b), p]))
    const lines = []
    for (const key of walls) {
      const p = byKey.get(key)
      if (p) lines.push({ from: p.from, to: p.to })
    }
    return { kind: 'lines', lines, color: '#fa5252', width: 3 }
  }

  // =======================================================================
  // ============================== actions ================================
  // =======================================================================

  // 1. Sites: the gap field, then the Poisson disc.
  const gapField = makeNoiseField(gapNoiseScale, gapNoiseOctaves)
  /** @param {number} gx @param {number} gy */
  const gapAt = (gx, gy) => gapMin + (gapMax - gapMin) * gapField(gx, gy)
  const { sites, buckets } = placeSites(gapAt)

  // 2. Cells: each site's cell and the neighbour pairs. adj lists each cell's neighbour cells.
  const { cellList, pairs, thinPairs, borders } = makeCells(sites, buckets)
  const adj = cellList.map((c) => c.neighbours.map((n) => n.site))
  const inside = cellList.filter((c) => !c.edge)

  // 3. Story roll, before growth: the combo sets the two arcs the loop needs.
  const combo = pick(
    LENGTH_COMBOS.map((c) => c.weight),
    LENGTH_COMBOS,
  )
  const storyOptions = STORIES[combo.name]
  const story = pick(
    storyOptions.map((st) => st.weight),
    storyOptions,
  )

  // 4. Fungal sim. A try with no loop by turnMax is thrown away, up to redoMax tries. With
  //    growSteps set, the first try stays, to watch it.
  const nutrients = makeNutrients(sites)
  const insideCells = inside.map((c) => c.site)
  let sim = runSim(adj, nutrients, insideCells, combo)
  let tries = 1
  // With growSteps set, the first try stays, so there are no redos.
  if (growSteps === 0) {
    while (!sim.skeleton && tries < redoMax) {
      tries++
      sim = runSim(adj, nutrients, insideCells, combo)
    }
  }
  if (!sim.skeleton && growSteps === 0)
    console.warn(`No try out of ${redoMax} grew a loop for ${combo.name}: keeping the last one`)

  // 5. Graph: each live cell is a node, each live link a link. Rooms are the mothers and every 2nd
  //    cell out; the cells between are corridors.
  const sk = sim.skeleton
  /** @type {Map<number, string>} */
  const sideOf = new Map()
  if (sk) {
    for (const i of sk.a) sideOf.set(i, 'A')
    for (const i of sk.b) sideOf.set(i, 'B')
  }
  const mothers = new Set(sim.colonies.map((c) => c.mother))
  /** @type {Map<number, Node>} */
  const nodeOf = new Map()
  let rooms = 0
  sim.cell.forEach((k, i) => {
    if (k.owner < 0) return
    const room = k.depth % 2 === 0
    const side = sideOf.get(i)
    let label = room ? 'room' : 'corridor'
    if (side) label = room ? 'loop' : 'loopCorridor'
    if (sk && i === sk.start) label = 'start'
    if (sk && i === sk.goal) label = 'goal'
    if (sk && i === sk.gym) label = 'gym'
    else if (room) rooms++
    /** @type {Record<string, any>} */
    const props = { gx: round(sites[i].gx, 3), gy: round(sites[i].gy, 3), room, colony: k.owner, turn: k.turn }
    props.depth = k.depth
    props.order = k.order
    props.nutrient = k.nutrient
    if (side) props.side = side
    if (mothers.has(i)) props.mother = true
    nodeOf.set(i, addNode(label, props))
  })
  for (const l of sim.linkMap.values()) {
    const a = nodeOf.get(l.a)
    const b = nodeOf.get(l.b)
    if (a && b) addLink(a, b, l.label, l.label === 'Gym')
  }
  const startNode = sk ? nodeOf.get(sk.start) : undefined
  if (startNode) startNode.props.story = story.name

  // 6. Prune: a corridor at the end of a branch leads nowhere, so it goes. Repeat until none is
  //    left, since two corridors can sit in a row where two colonies met. loopCorridor cells are on
  //    the frozen loop and never sit at an end.
  let pruned = 0
  const pruneCorridorEnds = () => {
    for (;;) {
      const ends = cells((n) => n.label === 'corridor' && links(n).length <= 1)
      if (ends.length === 0) break
      for (const n of ends) removeNode(n)
      pruned += ends.length
    }
  }
  pruneCorridorEnds()

  // 7. Dead ends. First find the loop cells: peel off every cell with one link or none, over and
  //    over, and what is left sits on a loop. Then walk out from the loop cells and count the
  //    rooms on the way. A cell past deadEndRooms rooms goes.
  /** @type {Map<Node, number>} */
  const linkCount = new Map(graph.nodes.map((n) => [n, links(n).length]))
  const onLoop = new Set(graph.nodes)
  let peel = graph.nodes.filter((n) => (linkCount.get(n) ?? 0) <= 1)
  while (peel.length > 0) {
    /** @type {Node[]} */
    const next = []
    for (const n of peel) {
      if (!onLoop.has(n)) continue
      onLoop.delete(n)
      for (const m of neighbours(n)) {
        if (!onLoop.has(m)) continue
        const left = (linkCount.get(m) ?? 0) - 1
        linkCount.set(m, left)
        if (left <= 1) next.push(m)
      }
    }
    peel = next
  }
  /** Rooms from the loop out to each cell off it, that cell included. @type {Map<Node, number>} */
  const roomsOut = new Map()
  const queue = [...onLoop]
  for (const n of queue) roomsOut.set(n, 0)
  for (let q = 0; q < queue.length; q++) {
    const n = queue[q]
    for (const m of neighbours(n)) {
      if (roomsOut.has(m)) continue
      roomsOut.set(m, (roomsOut.get(n) ?? 0) + (m.label === 'corridor' ? 0 : 1))
      queue.push(m)
    }
  }
  const tooFar = cells((n) => n.label !== 'gym' && (roomsOut.get(n) ?? 0) > deadEndRooms)
  for (const n of tooFar) removeNode(n)
  pruneCorridorEnds()
  // A cell no loop reaches sits in a colony that never joined one. Step 7 leaves it alone.
  const offMap = cells((n) => !roomsOut.has(n)).length
  if (offMap > 0) console.warn(`${offMap} cells sit in a part of the map with no loop`)

  showLayer('sites', sitesLayer(sites))
  showLayer('gap field', gapFieldLayer(gapAt))
  showLayer('cells', cellsLayer(cellList))
  showLayer('cell borders', bordersLayer(borders))
  showLayer('gap circles', gapCirclesLayer(sites))
  showLayer('neighbours', neighboursLayer(sites, pairs, 'rgba(233,236,239,0.45)', 1))
  showLayer('thin neighbours', neighboursLayer(sites, thinPairs, '#4dabf7', 2))
  showLayer(
    'nutrient',
    cellValuesLayer(cellList, (i) => nutrients[i]),
  )
  showLayer(
    'nutrient left',
    cellValuesLayer(cellList, (i) => sim.cell[i].nutrient),
  )
  showLayer(
    'growth order',
    cellValuesLayer(cellList, (i) => (sim.cell[i].owner < 0 ? null : sim.cell[i].turn)),
  )
  showLayer('colonies', coloniesLayer(cellList, sim.cell))
  showLayer('deadlocks', wallsLayer(borders, sim.walls))
  showLayer('box', boxLayer())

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
  const loopNote = sk ? `loop at turn ${sim.frozenAt}: A ${sk.aRooms} rooms, B ${sk.bRooms} rooms` : 'no loop fit'
  const { fusions, deadlocks, takes, blocked } = sim.counts
  console.log(
    `${combo.name} ${story.name} | try ${tries} | ${loopNote} | ${sim.turn} turns | rooms ${cells((n) => n.label !== 'corridor' && n.label !== 'loopCorridor' && n.label !== 'gym').length} (target ${roomTarget}, ${rooms} before pruning), routeMin ${routeMin} | ${sim.colonies.length} colonies | fusions ${fusions}, deadlocks ${deadlocks}, takes ${takes}, shortcuts blocked ${blocked} | pruned ${pruned} corridor ends, ${tooFar.length} dead-end cells`,
  )
  console.log('nodes:', graph.nodes.length, '| links:', graph.edges.length)
}
