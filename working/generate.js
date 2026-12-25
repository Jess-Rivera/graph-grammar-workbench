// @ts-check
/* eslint-disable no-unused-vars */
// Generate script for the Generate tab of the graph-grammar workbench.
//
// Save this file in VS Code, then click Run on the Generate tab. Run reads this
// file again, hands generate() an empty graph, and shows the map it makes. The
// same seed gives the same map; New map picks a new seed. If generate() throws,
// the canvas goes blank and the Console shows the error with its line.
//
// console.log output shows in the Console. Log a node, or an array of nodes, to
// get a link that selects it on the map.
//
// The canvas places each node by its gx and gy props. gy goes up the screen.
//
// The helpers are the same ones populate.js has. Change or add to them.

/**
 * @typedef {{ id: string, label: string, props: Record<string, any>, x?: number, y?: number }} Node
 * @typedef {{ id: string, source: string, target: string, label: string, directed: boolean, props: Record<string, any> }} Link
 * @typedef {{ nodes: Node[], edges: Link[] }} Graph
 * @typedef {{ next(): number, int(lo: number, hi: number): number, float(lo: number, hi: number): number }} Rng
 */

// =======================================================================
// ============================== settings ===============================
// =======================================================================
const loop = 1
const loopMax = 6
const gymMap = 1
const gymMax = 9
const distMin = 14
const distMax = 30
const straightWeightMult = 1
const maxSteps = 400
const redoMax = 5
const margin = 5

// Height map: Perlin noise with octaves, stretched to 0..heightMax.
const noiseScale = 6 // cells across one hill in the first octave
const noiseOctaves = 3 // each octave is half the size and half the strength of the one before
const heightMax = 10

// What showHeat shows after a run: 'heights', 'distance', 'inside' or 'fence'.
const heatView = 'heights'

// Route kinds. towardWeight and awayWeight are the pick weights. hillWeight (k) is how much
// the height map bends the route. stallWeight (c) is how hard Goal pulls after steps with
// no new closest distance to Goal.
/** @type {Record<string, { towardWeight: number, awayWeight: number, hillWeight: number, stallWeight: number }>} */
const ROUTE_KINDS = {
  short: { towardWeight: 10, awayWeight: 1, hillWeight: 0.4, stallWeight: 1 },
  long: { towardWeight: 4, awayWeight: 1, hillWeight: 1.2, stallWeight: 0.5 },
}

// Length roll: route A's kind, route B's kind, and the roll weight (from the grammar's CT1, CT2, CT4).
const LENGTH_COMBOS = [
  { name: 'LL', a: 'long', b: 'long', weight: 6 },
  { name: 'LS', a: 'long', b: 'short', weight: 6 },
  { name: 'SS', a: 'short', b: 'short', weight: 4 },
]

// Story roll: the stories each length combo can get, and the roll weight. Rolled after the walks.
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

// Daughters: forks grown off the route rooms after the story roll. Each route room rolls once
// (one daughter per room on a grid). A good daughter walks out and rejoins; a bad one stops short.
const daughterChance = 0.4 // chance a route room grows a daughter
const goodChance = 0.5 // chance a daughter is good (rejoins) instead of bad (dead end)
const childChance = 0.3 // chance a good daughter that rejoined grows one child
const goodLenMin = 3 // rooms a good daughter walks out before it may rejoin
const badLen = 2 // rooms in a bad daughter
const daughterStepsMax = 40 // a good daughter still walking after this many steps gives up
// Daughter walk: pick weights for the lowest score and the rest, and how much the height map bends it.
/** @type {{ towardWeight: number, awayWeight: number, hillWeight: number }} */
const DAUGHTER_WALK = { towardWeight: 6, awayWeight: 1, hillWeight: 0.5 }

// Webbing: after the daughters, each ring (a hole in the map that is not the main loop) rolls
// once to link two of its rooms that touch but are not linked. No new rooms. A link splits the
// ring in two, and both halves roll again.
const webChance = 0.5 // chance a ring gets a web link
const webRingMin = 6 // a ring rolls only when it has more rooms than this

const DIRECTIONS = [
  { x: 1, y: 0, name: 'right' },
  { x: -1, y: 0, name: 'left' },
  { x: 0, y: 1, name: 'up' },
  { x: 0, y: -1, name: 'down' },
]

/**
 * @param {object} input
 * @param {Graph} input.graph Starts empty. Add nodes and links to it.
 * @param {Rng} input.rng Seeded with the tab's seed, so the same seed gives the same map.
 * @param {(field: Map<string, number>) => void} input.showHeat Colours the grid dots by these values ('gx,gy' keys). The last call wins.
 */
export function generate({ graph, rng, showHeat }) {
  // =======================================================================
  // ============================== helpers ================================
  // =======================================================================

  // ---- find ----
  // Add and remove nodes with the change helpers below so node() and at() keep up.
  // Do not move a node by changing its gx or gy: at() would lose it.

  /** @type {Map<string, Node>} */
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))

  /** Nodes by grid cell, keyed 'gx,gy' like cellKey. @type {Map<string, Node>} */
  const byCell = new Map(graph.nodes.map((n) => [`${n.props.gx},${n.props.gy}`, n]))

  /** The node with this id, or undefined. @param {string} id */
  const node = (id) => byId.get(id)

  /** Every node where fn(n) is true; every node when there is no fn. @param {(n: Node) => boolean} [fn] */
  const cells = (fn = () => true) => graph.nodes.filter(fn)

  /** The node at a grid cell, or undefined. @param {number} gx @param {number} gy */
  const at = (gx, gy) => byCell.get(`${gx},${gy}`)

  // ---- neighbours and links ----

  /** Every link that touches n. @param {Node} n */
  const links = (n) => graph.edges.filter((e) => e.source === n.id || e.target === n.id)

  /** The nodes linked to n, each once. @param {Node} n */
  const neighbours = (n) => {
    const ids = new Set(links(n).map((e) => (e.source === n.id ? e.target : e.source)))
    /** @type {Node[]} */
    const out = []
    for (const id of ids) {
      const m = byId.get(id)
      if (m) out.push(m)
    }
    return out
  }

  /** The link between a and b in either direction, or undefined. @param {Node} a @param {Node} b */
  const linkBetween = (a, b) =>
    graph.edges.find((e) => (e.source === a.id && e.target === b.id) || (e.source === b.id && e.target === a.id))

  // ---- read ----

  /** True when a value is set (not undefined or null), like exists() in rule text. @param {unknown} v */
  const exists = (v) => v !== undefined && v !== null

  /** One piece of info from a node: its id, label, or any prop. @param {Node} n @param {string} name */
  const get = (n, name) => (name === 'id' || name === 'label' ? n[name] : n.props[name])

  /** Several pieces of info from a node, in the order you ask. @param {Node} n @param {string[]} names */
  const getAll = (n, names) => names.map((name) => get(n, name))

  // ---- random ----
  // All of these use rng, so the same graph and seed give the same result.

  /** A whole number from lo to hi, both ends included. Reversed ends are swapped. @param {number} lo @param {number} hi */
  const randInt = (lo, hi) => (lo <= hi ? rng.int(lo, hi) : rng.int(hi, lo))

  /** A number from lo to hi. @param {number} lo @param {number} hi */
  const randFloat = (lo, hi) => rng.float(Math.min(lo, hi), Math.max(lo, hi))

  /** True with odds p, from 0 to 1. @param {number} p */
  const chance = (p) => rng.next() < p

  /**
   * One of the values, picked by weight: pick([6, 1], ['encounter', 'puzzle']).
   * @template T
   * @param {number[]} weights
   * @param {T[]} values
   * @returns {T}
   */
  const pick = (weights, values) => {
    if (weights.length !== values.length) throw new Error(`pick: ${weights.length} weights for ${values.length} values`)
    const total = weights.reduce((a, b) => a + b, 0)
    if (!(total > 0)) throw new Error('pick: the weights add up to 0')
    let r = rng.next() * total
    for (let i = 0; i < values.length; i++) {
      r -= weights[i]
      if (r < 0) return values[i]
    }
    return values[values.length - 1]
  }

  /**
   * A shuffled copy of arr.
   * @template T
   * @param {T[]} arr
   * @returns {T[]}
   */
  const shuffle = (arr) => {
    const out = [...arr]
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }

  // ---- path ----

  /**
   * The shortest route from a to b as a list of nodes, a and b included, or null
   * when there is none. Ignores link direction. With `through`, every node in
   * between must have that label.
   * @param {Node} a
   * @param {Node} b
   * @param {string} [through]
   * @returns {Node[] | null}
   */
  const path = (a, b, through) => {
    /** @type {Map<string, string[]>} */
    const adj = new Map()
    /** @param {string} from @param {string} to */
    const join = (from, to) => {
      const list = adj.get(from)
      if (list) list.push(to)
      else adj.set(from, [to])
    }
    for (const e of graph.edges) {
      join(e.source, e.target)
      join(e.target, e.source)
    }
    /** @type {Map<string, string | null>} */
    const prev = new Map([[a.id, null]])
    const queue = [a.id]
    for (let i = 0; i < queue.length && !prev.has(b.id); i++) {
      for (const next of adj.get(queue[i]) ?? []) {
        const m = byId.get(next)
        if (!m || prev.has(next)) continue
        if (through !== undefined && next !== b.id && m.label !== through) continue
        prev.set(next, queue[i])
        queue.push(next)
      }
    }
    if (!prev.has(b.id)) return null
    /** @type {Node[]} */
    const route = []
    /** @type {string | null} */
    let id = b.id
    while (id !== null) {
      const m = byId.get(id)
      if (m) route.unshift(m)
      id = prev.get(id) ?? null
    }
    return route
  }

  /** Links walked from a to b, or null when there is no route. Same options as path(). @param {Node} a @param {Node} b @param {string} [through] */
  const dist = (a, b, through) => {
    const route = path(a, b, through)
    return route ? route.length - 1 : null
  }

  // ---- change ----
  // To relabel a node or set a prop, assign it: n.label = 'field', n.props.role = 'puzzle'.

  const usedIds = new Set([...graph.nodes.map((n) => n.id), ...graph.edges.map((e) => e.id)])
  let idCount = 0
  /** An id that no node or link has yet. @param {string} prefix */
  const freshId = (prefix) => {
    let id = ''
    do {
      id = `${prefix}${++idCount}`
    } while (usedIds.has(id))
    usedIds.add(id)
    return id
  }

  /**
   * Remove every item of arr where fn is true, in place.
   * @template T
   * @param {T[]} arr
   * @param {(item: T) => boolean} fn
   */
  const removeWhere = (arr, fn) => {
    for (let i = arr.length - 1; i >= 0; i--) if (fn(arr[i])) arr.splice(i, 1)
  }

  /** Add a node and return it. It gets a new id. @param {string} label @param {Record<string, any>} [props] */
  const addNode = (label, props = {}) => {
    /** @type {Node} */
    const n = { id: freshId('gn'), label, props: { ...props } }
    graph.nodes.push(n)
    byId.set(n.id, n)
    byCell.set(`${n.props.gx},${n.props.gy}`, n)
    return n
  }

  /** Remove a node and every link that touches it. @param {Node} n */
  const removeNode = (n) => {
    removeWhere(graph.edges, (e) => e.source === n.id || e.target === n.id)
    removeWhere(graph.nodes, (m) => m.id === n.id)
    byId.delete(n.id)
    const key = `${n.props.gx},${n.props.gy}`
    if (byCell.get(key) === n) byCell.delete(key)
  }

  /** Add a link from a to b and return it. Undirected unless `directed`. @param {Node} a @param {Node} b @param {string} [label] @param {boolean} [directed] */
  const addLink = (a, b, label = '', directed = false) => {
    /** @type {Link} */
    const e = { id: freshId('ge'), source: a.id, target: b.id, label, directed, props: {} }
    graph.edges.push(e)
    return e
  }

  /** Remove a link. @param {Link} l */
  const removeLink = (l) => removeWhere(graph.edges, (e) => e.id === l.id)

  // =======================================================================
  // ============================== map setup ==============================
  // =======================================================================
  // --- map setup variables ---
  // ---------------------------
  const progress = ((loop - 1) * gymMax + gymMap - 1) / (loopMax * gymMax - 1)
  const distance = Math.round(distMin + progress * (distMax - distMin))

  // 1. Start, Goal and Gym
  const start = addNode('start', { gx: 0, gy: 0 })
  const goalX = randInt(-distance, distance)
  let goalY = distance - Math.abs(goalX)
  if (chance(0.5)) goalY = -goalY
  const goal = addNode('goal', { gx: goalX, gy: goalY })
  const gymSide = shuffle(DIRECTIONS)[0]
  const gym = addNode('gym', { gx: goalX + gymSide.x, gy: goalY + gymSide.y })
  addLink(goal, gym, 'Gym', true)

  // 2. Bounding box
  const boundingBox = {
    leftEdge: Math.min(start.props.gx, goal.props.gx) - margin,
    rightEdge: Math.max(start.props.gx, goal.props.gx) + margin,
    topEdge: Math.max(start.props.gy, goal.props.gy) + margin,
    bottomEdge: Math.min(start.props.gy, goal.props.gy) - margin,
  }

  // --- map setup functions ---
  // ---------------------------

  /** The text key a Map or Set uses for a grid cell: '4,-9'. @param {number} gx @param {number} gy */
  const cellKey = (gx, gy) => `${gx},${gy}`

  /** @param {number} gx @param {number} gy */
  const distanceToGoal = (gx, gy) => {
    const gapX = Math.abs(goal.props.gx - gx)
    const gapY = Math.abs(goal.props.gy - gy)
    return gapX + gapY
  }

  /** @param {number} gx @param {number} gy */
  const inBox = (gx, gy) => {
    return (
      boundingBox.leftEdge <= gx &&
      gx <= boundingBox.rightEdge &&
      boundingBox.bottomEdge <= gy &&
      gy <= boundingBox.topEdge
    )
  }

  /** Fence cells, filled in by makeFence. Only the floods during the walks look at it. @type {Set<string>} */
  let fence = new Set()

  /**
   * Flood out from the source cells: every free cell in the box gets its steps to the
   * nearest source. A node blocks the flood (a source can be a node, like Goal). With
   * useFence, fence cells block it too. A cell the flood cannot reach gets no value.
   * @param {{ gx: number, gy: number }[]} sources
   * @param {boolean} useFence
   * @param {(gx: number, gy: number) => boolean} [canUse] when given, the flood only enters cells where it is true
   */
  const flood = (sources, useFence, canUse = () => true) => {
    /** @type {Map<string, number>} */
    const distances = new Map()
    const queue = []
    for (const s of sources) {
      distances.set(cellKey(s.gx, s.gy), 0)
      queue.push({ gx: s.gx, gy: s.gy })
    }
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i]
      const cellValue = distances.get(cellKey(cell.gx, cell.gy)) ?? 0
      for (const d of DIRECTIONS) {
        const gx = cell.gx + d.x
        const gy = cell.gy + d.y
        const key = cellKey(gx, gy)
        if (!inBox(gx, gy) || distances.has(key) || at(gx, gy)) continue
        if (useFence && fence.has(key)) continue
        if (!canUse(gx, gy)) continue
        distances.set(key, cellValue + 1)
        queue.push({ gx, gy })
      }
    }
    return distances
  }

  /** Walking distance to Goal from every free cell, going around rooms and the fence. */
  const goalFlood = () => flood([{ gx: goal.props.gx, gy: goal.props.gy }], true)

  /**
   * One octave of Perlin noise. Each lattice point (every `scale` cells) gets a random
   * slope; a cell's value blends the slopes of the 4 points around it. Returns a function
   * from a cell to a value of about -0.7 to 0.7.
   * @param {number} scale cells between lattice points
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
    // A random offset per octave, so lattice points do not sit on whole cells.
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
      /** How much the corner's slope raises this cell. @param {number} di @param {number} dj */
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

  /** Height of every cell in the box, 0 (valley) to heightMax (hill). Octaves add finer, weaker layers. */
  const makeHeights = () => {
    const octaves = []
    for (let o = 0; o < noiseOctaves; o++) {
      octaves.push({ noise: perlinOctave(noiseScale / 2 ** o), strength: 0.5 ** o })
    }
    /** @type {Map<string, number>} */
    const raw = new Map()
    let lowest = Infinity
    let highest = -Infinity
    for (let gx = boundingBox.leftEdge; gx <= boundingBox.rightEdge; gx++) {
      for (let gy = boundingBox.bottomEdge; gy <= boundingBox.topEdge; gy++) {
        let h = 0
        for (const o of octaves) h += o.strength * o.noise(gx, gy)
        raw.set(cellKey(gx, gy), h)
        lowest = Math.min(lowest, h)
        highest = Math.max(highest, h)
      }
    }
    // Stretch to 0..heightMax.
    /** @type {Map<string, number>} */
    const heights = new Map()
    for (const [key, h] of raw) heights.set(key, ((h - lowest) / (highest - lowest || 1)) * heightMax)
    return heights
  }

  /**
   * The fence: on each row (or column) along the line's longer axis, from box edge to box
   * edge, the cell closest to the straight Start-Goal line. Start and Goal are skipped. A
   * cell straight next to Start or Goal moves one cell sideways to the diagonal, toward the
   * side the line is on, so each half keeps 2 of Start's sides and 2 of Goal's. A dead
   * straight line has no side, so it gets a 50/50 tilt.
   */
  const makeFence = () => {
    /** @type {Set<string>} */
    const fenceCells = new Set()
    const dx = goal.props.gx - start.props.gx
    const dy = goal.props.gy - start.props.gy
    const tilt = dx === 0 || dy === 0 ? (chance(0.5) ? 1 : -1) : 0
    const alongY = Math.abs(dy) >= Math.abs(dx)
    const first = alongY ? boundingBox.bottomEdge : boundingBox.leftEdge
    const last = alongY ? boundingBox.topEdge : boundingBox.rightEdge
    for (let a = first; a <= last; a++) {
      // Where the line crosses this row (alongY) or column, on the other axis.
      const b = alongY
        ? start.props.gx + (dx * (a - start.props.gy)) / dy
        : start.props.gy + (dy * (a - start.props.gx)) / dx
      let cb = Math.round(b)
      for (const end of [start, goal]) {
        const endA = alongY ? end.props.gy : end.props.gx
        const endB = alongY ? end.props.gx : end.props.gy
        if (cb === endB && Math.abs(a - endA) === 1) {
          cb += b !== cb ? Math.sign(b - cb) : -tilt * Math.sign(a - endA)
        }
      }
      const gx = alongY ? cb : a
      const gy = alongY ? a : cb
      if (at(gx, gy)) continue // Start or Goal
      fenceCells.add(cellKey(gx, gy))
    }
    return fenceCells
  }

  /** @param {Node} n */
  const openSpots = (n) => {
    return DIRECTIONS.filter((d) => !at(n.props.gx + d.x, n.props.gy + d.y))
  }

  /**
   * @typedef {{
   *   route: string,
   *   half: Map<string, number>,
   *   kind: { towardWeight: number, awayWeight: number, hillWeight: number, stallWeight: number },
   *   lastStep: { gx: number, gy: number },
   *   stall: number,
   *   closest: number,
   * }} Walk
   */

  /**
   * One step of a walk from room n. Score per free cell:
   * (1 + stallWeight * stall) * distance to Goal + hillWeight * height.
   * Toward = the lowest score; pick rolls by the walk's weights.
   * @param {Node} n
   * @param {Walk} walk
   */
  const takeStep = (n, walk) => {
    const distances = goalFlood()
    const lastDirection = { x: n.props.gx - walk.lastStep.gx, y: n.props.gy - walk.lastStep.gy }
    // Free cells that can still reach Goal. The first step must land in this route's half.
    const openNextStep = []
    for (const d of openSpots(n)) {
      const key = cellKey(n.props.gx + d.x, n.props.gy + d.y)
      if (!distances.has(key)) continue
      if (n === start && !walk.half.has(key)) continue
      openNextStep.push(d)
    }
    if (openNextStep.length === 0) return null
    const scores = []
    let lowest = Infinity
    for (const d of openNextStep) {
      const key = cellKey(n.props.gx + d.x, n.props.gy + d.y)
      const score =
        (1 + walk.kind.stallWeight * walk.stall) * (distances.get(key) ?? 0) +
        walk.kind.hillWeight * (heights.get(key) ?? 0)
      scores.push(score)
      if (score < lowest) lowest = score
    }
    const weights = []
    for (let i = 0; i < openNextStep.length; i++) {
      const d = openNextStep[i]
      let weight = scores[i] === lowest ? walk.kind.towardWeight : walk.kind.awayWeight
      if (d.x === lastDirection.x && d.y === lastDirection.y) weight = weight * straightWeightMult
      weights.push(weight)
    }

    const nextStep = pick(weights, openNextStep)
    const gx = n.props.gx + nextStep.x
    const gy = n.props.gy + nextStep.y
    const room = addNode('loop', { gx, gy, side: walk.route })
    addLink(n, room, `route${walk.route}`)
    // Stall counter: resets only on a new closest-ever distance to Goal.
    const roomDistance = distances.get(cellKey(gx, gy)) ?? Infinity
    if (roomDistance < walk.closest) {
      walk.closest = roomDistance
      walk.stall = 0
    } else walk.stall++
    walk.lastStep = { gx: n.props.gx, gy: n.props.gy }
    return room
  }

  /**
   * Walk one route from Start until next to Goal, then link it to Goal.
   * @param {string} route 'A' or 'B'
   * @param {Map<string, number>} half the cells of this route's side of the fence
   * @param {string} kindName a ROUTE_KINDS key: 'short' or 'long'
   */
  const walkRoute = (route, half, kindName) => {
    /** @type {Walk} */
    const walk = {
      route,
      half,
      kind: ROUTE_KINDS[kindName],
      lastStep: { gx: start.props.gx, gy: start.props.gy },
      stall: 0,
      closest: Infinity,
    }
    let currentRoom = start
    let roomCount = 0
    while (distanceToGoal(currentRoom.props.gx, currentRoom.props.gy) > 1 && roomCount < maxSteps) {
      const room = takeStep(currentRoom, walk)
      if (!room) break
      currentRoom = room
      roomCount++
    }
    const arrived = distanceToGoal(currentRoom.props.gx, currentRoom.props.gy) === 1
    if (arrived) addLink(currentRoom, goal, `route${route}`)
    return { arrived, rooms: roomCount }
  }

  /** Remove every route room, and the links with them. */
  const clearRoutes = () => {
    for (const n of cells((n) => n.label === 'loop')) removeNode(n)
  }

  /** Cells outside the loop: a flood from the box edge, fence off. Everything it cannot reach that is not a node is inside. */
  const findInside = () => {
    const edge = []
    for (let gx = boundingBox.leftEdge; gx <= boundingBox.rightEdge; gx++) {
      for (let gy = boundingBox.bottomEdge; gy <= boundingBox.topEdge; gy++) {
        const onEdge =
          gx === boundingBox.leftEdge ||
          gx === boundingBox.rightEdge ||
          gy === boundingBox.bottomEdge ||
          gy === boundingBox.topEdge
        if (onEdge && !at(gx, gy)) edge.push({ gx, gy })
      }
    }
    const outside = flood(edge, false)
    /** @type {Set<string>} */
    const inside = new Set()
    for (let gx = boundingBox.leftEdge; gx <= boundingBox.rightEdge; gx++) {
      for (let gy = boundingBox.bottomEdge; gy <= boundingBox.topEdge; gy++) {
        const key = cellKey(gx, gy)
        if (!outside.has(key) && !at(gx, gy)) inside.add(key)
      }
    }
    return { inside, outside }
  }

  // --- set base graph ---
  // ----------------------

  // 3. Height map
  const heights = makeHeights()

  // 4. Fence
  fence = makeFence()

  // 5. The two halves. Flood from one of Start's free sides: the sides it reaches are one
  //    half, the rest the other. Then a coin flip says which half is route A.
  const startSides = []
  for (const d of DIRECTIONS) {
    const gx = start.props.gx + d.x
    const gy = start.props.gy + d.y
    if (!at(gx, gy) && !fence.has(cellKey(gx, gy))) startSides.push({ gx, gy })
  }
  const halfOne = flood([startSides[0]], true)
  const otherSide = startSides.find((c) => !halfOne.has(cellKey(c.gx, c.gy)))
  if (!otherSide) throw new Error('The fence did not split the sides of Start into two halves')
  const halfTwo = flood([otherSide], true)
  const [halfA, halfB] = chance(0.5) ? [halfOne, halfTwo] : [halfTwo, halfOne]

  // 6. Length roll
  const combo = pick(
    LENGTH_COMBOS.map((c) => c.weight),
    LENGTH_COMBOS,
  )
  start.props.routeLengths = combo.name

  // 7, 8 and 10. Walk A, then B; redo both if a route did not arrive, or on an LS map B
  //    is not shorter than A. Up to redoMax tries; the last try stays either way.
  let tries = 0
  let done = false
  let routeA = { arrived: false, rooms: 0 }
  let routeB = { arrived: false, rooms: 0 }
  while (tries < redoMax && !done) {
    tries++
    clearRoutes()
    routeA = walkRoute('A', halfA, combo.a)
    routeB = walkRoute('B', halfB, combo.b)
    const lengthsFit = combo.name !== 'LS' || routeA.rooms > routeB.rooms
    done = routeA.arrived && routeB.arrived && lengthsFit
  }
  if (!done) console.warn(`No try out of ${redoMax} fit ${combo.name}: keeping the last one`)

  // 9. Fence off, then inside and outside of the loop.
  const { inside, outside } = findInside()

  // 11. Story roll, after the walks so the story does not change the routes.
  const storyOptions = STORIES[combo.name]
  const story = pick(
    storyOptions.map((s) => s.weight),
    storyOptions,
  )
  start.props.story = story.name

  // =======================================================================
  // ============================== generate functions =====================
  // =======================================================================

  // --- daughters ---
  // A daughter is a fork grown off one room. A good daughter walks out and rejoins: its paired
  // good daughter, or else its route. A bad daughter stops after badLen rooms. Good daughters
  // are 'detour' rooms with 'detour' links; bad ones are 'deadEnd' rooms with 'spur' links.

  /**
   * @typedef {{
   *   route: string,
   *   parent: Node,
   *   rooms: Node[],
   *   good: boolean,
   *   inside: boolean,
   * }} Daughter
   */

  /** Grid steps between two nodes. @param {Node} a @param {Node} b */
  const cellGap = (a, b) => Math.abs(a.props.gx - b.props.gx) + Math.abs(a.props.gy - b.props.gy)

  /** The rooms of one route in order, Start first and Goal last. @param {string} route 'A' or 'B' */
  const routeRooms = (route) => {
    const rooms = [start]
    let current = start
    /** @type {Node | null} */
    let previous = null
    while (current !== goal) {
      /** @type {Node | undefined} */
      let next
      for (const m of neighbours(current)) {
        if (m !== previous && linkBetween(current, m)?.label === `route${route}`) next = m
      }
      if (!next) break
      rooms.push(next)
      previous = current
      current = next
    }
    return rooms
  }

  /** Rooms of a daughter's route it may rejoin: not Start, Goal or its own parent. @param {Daughter} d */
  const routeTargets = (d) => routeRooms(d.route).filter((n) => n !== start && n !== goal && n !== d.parent)

  /** True when a daughter of this route may use the cell: free, in the box, not next to the other route. @param {string} route @param {number} gx @param {number} gy */
  const daughterCanUse = (route, gx, gy) => {
    if (!inBox(gx, gy) || at(gx, gy)) return false
    for (const d of DIRECTIONS) {
      const m = at(gx + d.x, gy + d.y)
      if (m && exists(m.props.side) && m.props.side !== route) return false
    }
    return true
  }

  /** Free cells next to n that a daughter of this route may use. @param {Node} n @param {string} route */
  const sproutCells = (n, route) => {
    const out = []
    for (const d of DIRECTIONS) {
      const gx = n.props.gx + d.x
      const gy = n.props.gy + d.y
      if (daughterCanUse(route, gx, gy)) out.push({ gx, gy })
    }
    return out
  }

  /** The cells of every room of this route, its daughters included. @param {string} route */
  const ownRoomCells = (route) => cells((n) => n.props.side === route).map((n) => ({ gx: n.props.gx, gy: n.props.gy }))

  /** Links from `from` to every node it can reach, by any link. @param {Node} from */
  const linkDistances = (from) => {
    /** @type {Map<string, number>} */
    const steps = new Map([[from.id, 0]])
    const queue = [from]
    for (let i = 0; i < queue.length; i++) {
      const n = queue[i]
      for (const m of neighbours(n)) {
        if (steps.has(m.id)) continue
        steps.set(m.id, (steps.get(n.id) ?? 0) + 1)
        queue.push(m)
      }
    }
    return steps
  }

  /**
   * True when some node is now fewer links from Goal than it was in `before`. With `only`,
   * just the nodes where only(n) is true count.
   * @param {Map<string, number>} before
   * @param {(n: Node) => boolean} [only]
   */
  const madeShortcut = (before, only = () => true) => {
    const after = linkDistances(goal)
    for (const [id, steps] of before) {
      const n = node(id)
      if (n && only(n) && (after.get(id) ?? Infinity) < steps) return true
    }
    return false
  }

  /**
   * Add a daughter's first room on a cell next to its parent, and roll good or bad.
   * @param {Node} parent
   * @param {{ gx: number, gy: number }} cell
   * @param {string} route
   * @param {boolean} inside
   * @returns {Daughter}
   */
  const sprout = (parent, cell, route, inside) => {
    const good = chance(goodChance)
    const room = addNode(good ? 'detour' : 'deadEnd', { gx: cell.gx, gy: cell.gy, side: route })
    addLink(parent, room, good ? 'detour' : 'spur')
    return { route, parent, rooms: [room], good, inside }
  }

  /**
   * One step of a daughter's walk from its last room. Until it has leaveRooms rooms it heads
   * away from its route's rooms; after that, toward the targets. Score per cell:
   * hillWeight * height, plus the steps to a target (or minus the steps from its route while
   * leaving). Toward = the lowest score; pick rolls by DAUGHTER_WALK. With targets, only cells
   * that can still reach one count. Returns the new room, or null when there is no cell.
   * @param {Daughter} daughter
   * @param {Node[]} targets
   * @param {number} leaveRooms
   */
  const daughterStep = (daughter, targets, leaveRooms) => {
    const last = daughter.rooms[daughter.rooms.length - 1]
    /** @param {number} gx @param {number} gy */
    const canUse = (gx, gy) => daughterCanUse(daughter.route, gx, gy)
    const leaving = daughter.rooms.length < leaveRooms
    const toTarget =
      targets.length > 0
        ? flood(
            targets.map((t) => ({ gx: t.props.gx, gy: t.props.gy })),
            false,
            canUse,
          )
        : null
    const fromOwn = leaving ? flood(ownRoomCells(daughter.route), false, canUse) : null
    const options = []
    const scores = []
    for (const cell of sproutCells(last, daughter.route)) {
      const key = cellKey(cell.gx, cell.gy)
      if (toTarget && !toTarget.has(key)) continue
      const hill = DAUGHTER_WALK.hillWeight * (heights.get(key) ?? 0)
      const score = leaving ? hill - (fromOwn?.get(key) ?? 0) : hill + (toTarget?.get(key) ?? 0)
      options.push(cell)
      scores.push(score)
    }
    if (options.length === 0) return null
    const lowest = Math.min(...scores)
    const weights = scores.map((s) => (s === lowest ? DAUGHTER_WALK.towardWeight : DAUGHTER_WALK.awayWeight))
    const cell = pick(weights, options)
    const room = addNode(last.label, { gx: cell.gx, gy: cell.gy, side: daughter.route })
    addLink(last, room, daughter.good ? 'detour' : 'spur')
    daughter.rooms.push(room)
    return room
  }

  /**
   * Walk a good daughter until it has goodLenMin rooms and is next to a target, then link it
   * there. If that link would give any node a shorter way to Goal, or the walk is boxed in or
   * passes daughterStepsMax, the walk is taken back to the first room and this returns false.
   * @param {Daughter} daughter
   * @param {Node[]} targets
   */
  const growGood = (daughter, targets) => {
    const before = linkDistances(goal)
    for (let steps = 0; steps < daughterStepsMax; steps++) {
      const last = daughter.rooms[daughter.rooms.length - 1]
      const target = daughter.rooms.length >= goodLenMin ? targets.find((t) => cellGap(t, last) === 1) : undefined
      if (target) {
        const closing = addLink(last, target, 'detour')
        if (!madeShortcut(before)) return true
        removeLink(closing)
        break
      }
      if (!daughterStep(daughter, targets, goodLenMin)) break
    }
    for (const room of daughter.rooms.slice(1)) removeNode(room)
    daughter.rooms = daughter.rooms.slice(0, 1)
    return false
  }

  /** Grow a bad daughter out to badLen rooms, away from its route. Stops early when boxed in. @param {Daughter} daughter */
  const growBad = (daughter) => {
    while (daughter.rooms.length < badLen) {
      if (!daughterStep(daughter, [], Infinity)) break
    }
  }

  /** A good daughter that found no way back becomes a bad one. growGeneration grows it after. @param {Daughter} daughter */
  const trimToBad = (daughter) => {
    daughter.good = false
    daughter.rooms[0].label = 'deadEnd'
    const link = linkBetween(daughter.parent, daughter.rooms[0])
    if (link) link.label = 'spur'
  }

  /**
   * Pair good daughters, nearest on the grid first. Two can pair only on the same route and
   * the same side of the loop, and only when their gap + 2 is not less than the links between
   * their parents: any walk between them is then at least as long as the route stretch.
   * @param {Daughter[]} goods
   */
  const pairUp = (goods) => {
    const options = []
    for (let i = 0; i < goods.length; i++) {
      for (let j = i + 1; j < goods.length; j++) {
        const a = goods[i]
        const b = goods[j]
        if (a.route !== b.route || a.inside !== b.inside) continue
        const gap = cellGap(a.rooms[0], b.rooms[0])
        if (gap + 2 < (dist(a.parent, b.parent) ?? Infinity)) continue
        options.push({ a, b, gap })
      }
    }
    options.sort((x, y) => x.gap - y.gap)
    /** @type {Set<Daughter>} */
    const paired = new Set()
    const pairs = []
    for (const o of options) {
      if (paired.has(o.a) || paired.has(o.b)) continue
      paired.add(o.a)
      paired.add(o.b)
      pairs.push(o)
    }
    return pairs
  }

  /**
   * Grow one generation: pairs first (one walk from a to b), then the good daughters left over
   * toward rejoinTargets, then the bad ones (trimmed good ones too). Returns the good daughters
   * that rejoined; a pair counts once, with b's room added to a's rooms.
   * @param {Daughter[]} daughters
   * @param {(d: Daughter) => Node[]} rejoinTargets
   */
  const growGeneration = (daughters, rejoinTargets) => {
    const goods = daughters.filter((d) => d.good)
    /** @type {Daughter[]} */
    const grown = []
    /** @type {Set<Daughter>} */
    const done = new Set()
    for (const { a, b } of pairUp(goods)) {
      if (!growGood(a, [b.rooms[0]])) continue
      a.rooms.push(...b.rooms)
      grown.push(a)
      done.add(a)
      done.add(b)
    }
    for (const d of goods) {
      if (done.has(d)) continue
      if (growGood(d, rejoinTargets(d))) grown.push(d)
      else trimToBad(d)
    }
    for (const d of daughters) if (!d.good) growBad(d)
    return grown
  }

  /**
   * Generation 1: each route room rolls once for a daughter. It takes an outside cell when the
   * room has one; it goes inside only when the room has none and the map's one inside slot is free.
   */
  const rollDaughters = () => {
    /** @type {Daughter[]} */
    const daughters = []
    let insideUsed = false
    for (const route of ['A', 'B']) {
      for (const room of routeRooms(route)) {
        if (room === start || room === goal || !chance(daughterChance)) continue
        const free = sproutCells(room, route)
        const outsideCells = free.filter((c) => outside.has(cellKey(c.gx, c.gy)))
        const insideCells = free.filter((c) => inside.has(cellKey(c.gx, c.gy)))
        if (outsideCells.length > 0) {
          daughters.push(sprout(room, shuffle(outsideCells)[0], route, false))
        } else if (insideCells.length > 0 && !insideUsed) {
          insideUsed = true
          daughters.push(sprout(room, shuffle(insideCells)[0], route, true))
        }
      }
    }
    return daughters
  }

  /**
   * Generation 2: each good daughter that rejoined rolls once for one child, off any of its
   * rooms. The inside fork gets none, so the map keeps one fork inside.
   * @param {Daughter[]} grown
   */
  const rollChildren = (grown) => {
    /** @type {Daughter[]} */
    const children = []
    for (const d of grown) {
      if (d.inside || !chance(childChance)) continue
      const spots = []
      for (const room of d.rooms) {
        for (const cell of sproutCells(room, d.route)) spots.push({ room, cell })
      }
      if (spots.length === 0) continue
      const spot = shuffle(spots)[0]
      children.push(sprout(spot.room, spot.cell, d.route, false))
    }
    return children
  }

  // --- webbing ---
  // A square is the gap between four cells: square (sx, sy) has corners (sx, sy), (sx + 1, sy),
  // (sx, sy + 1) and (sx + 1, sy + 1). Each move out of a square crosses one side, and a link on
  // that side is a wall. Squares flood until walls stop them, and each region they fill is one
  // hole in the map: the outside, the main loop, or a ring.

  /**
   * The two cells at the ends of the side a square crosses when it moves d.
   * @param {number} sx @param {number} sy @param {{ x: number, y: number }} d
   */
  const sideCells = (sx, sy, d) => {
    if (d.x === 1)
      return [
        { gx: sx + 1, gy: sy },
        { gx: sx + 1, gy: sy + 1 },
      ]
    if (d.x === -1)
      return [
        { gx: sx, gy: sy },
        { gx: sx, gy: sy + 1 },
      ]
    if (d.y === 1)
      return [
        { gx: sx, gy: sy + 1 },
        { gx: sx + 1, gy: sy + 1 },
      ]
    return [
      { gx: sx, gy: sy },
      { gx: sx + 1, gy: sy },
    ]
  }

  /** True when a link runs along the side a square crosses when it moves d. @param {number} sx @param {number} sy @param {{ x: number, y: number }} d */
  const isWall = (sx, sy, d) => {
    const [c1, c2] = sideCells(sx, sy, d)
    const a = at(c1.gx, c1.gy)
    const b = at(c2.gx, c2.gy)
    return !!a && !!b && !!linkBetween(a, b)
  }

  /** True for squares the flood may use: the box plus one column left and one row below, so the outside is one region. @param {number} sx @param {number} sy */
  const inSquareRange = (sx, sy) =>
    boundingBox.leftEdge - 1 <= sx &&
    sx <= boundingBox.rightEdge &&
    boundingBox.bottomEdge - 1 <= sy &&
    sy <= boundingBox.topEdge

  /**
   * Every square in the same region as (sx, sy), keyed 'sx,sy' like cellKey.
   * @param {number} sx @param {number} sy
   * @returns {Map<string, { sx: number, sy: number }>}
   */
  const squareRegion = (sx, sy) => {
    const region = new Map([[cellKey(sx, sy), { sx, sy }]])
    const queue = [{ sx, sy }]
    for (let i = 0; i < queue.length; i++) {
      const square = queue[i]
      for (const d of DIRECTIONS) {
        const next = { sx: square.sx + d.x, sy: square.sy + d.y }
        const key = cellKey(next.sx, next.sy)
        if (!inSquareRange(next.sx, next.sy) || region.has(key)) continue
        if (isWall(square.sx, square.sy, d)) continue
        region.set(key, next)
        queue.push(next)
      }
    }
    return region
  }

  /**
   * True when a region is a ring: not the outside (that holds the corner square past the box)
   * and not the main loop (Start is a corner of one of its squares).
   * @param {Map<string, { sx: number, sy: number }>} region
   */
  const isRing = (region) => {
    if (region.has(cellKey(boundingBox.leftEdge - 1, boundingBox.bottomEdge - 1))) return false
    for (const s of region.values()) {
      const startX = start.props.gx - s.sx
      const startY = start.props.gy - s.sy
      if ((startX === 0 || startX === 1) && (startY === 0 || startY === 1)) return false
    }
    return true
  }

  /**
   * Rooms on a ring: the links with the region on one side only. A dead end poking in has the
   * region on both sides of its links, so it does not count.
   * @param {Map<string, { sx: number, sy: number }>} region
   */
  const ringSize = (region) => {
    let size = 0
    for (const s of region.values()) {
      for (const d of DIRECTIONS) {
        if (!region.has(cellKey(s.sx + d.x, s.sy + d.y)) && isWall(s.sx, s.sy, d)) size++
      }
    }
    return size
  }

  /**
   * Pairs of rooms inside a region that touch but are not linked, with the two squares beside
   * the gap. Dead ends and the gym never web. Each gap is seen once, from its left or lower square.
   * @param {Map<string, { sx: number, sy: number }>} region
   */
  const webPairs = (region) => {
    const pairs = []
    for (const s of region.values()) {
      for (const d of DIRECTIONS) {
        if (d.x === -1 || d.y === -1) continue
        const next = { sx: s.sx + d.x, sy: s.sy + d.y }
        if (!region.has(cellKey(next.sx, next.sy))) continue
        const [c1, c2] = sideCells(s.sx, s.sy, d)
        const a = at(c1.gx, c1.gy)
        const b = at(c2.gx, c2.gy)
        if (!a || !b || linkBetween(a, b)) continue
        if ([a, b].some((n) => n.label === 'deadEnd' || n.label === 'gym')) continue
        pairs.push({ a, b, squares: [s, next] })
      }
    }
    return pairs
  }

  /** Start and the route's loop rooms: the rooms a web link may not bring closer to Goal. @param {Node} n */
  const isRouteRoom = (n) => n === start || n.label === 'loop'

  /** One square from each ring, to start the web queue. */
  const ringSquares = () => {
    /** @type {Set<string>} */
    const seen = new Set()
    const squares = []
    for (let sx = boundingBox.leftEdge - 1; sx <= boundingBox.rightEdge; sx++) {
      for (let sy = boundingBox.bottomEdge - 1; sy <= boundingBox.topEdge; sy++) {
        if (seen.has(cellKey(sx, sy))) continue
        const region = squareRegion(sx, sy)
        for (const key of region.keys()) seen.add(key)
        if (isRing(region)) squares.push({ sx, sy })
      }
    }
    return squares
  }

  /**
   * Each ring over webRingMin rooms rolls webChance once. On a hit, one pair that gives no route
   * room a shorter way to Goal gets a 'web' link, picked at random. The two squares beside the
   * new link join the queue, so both halves roll. Returns the rings and web links made.
   */
  const growWebs = () => {
    const queue = ringSquares()
    const rings = queue.length
    let webs = 0
    for (let i = 0; i < queue.length; i++) {
      const region = squareRegion(queue[i].sx, queue[i].sy)
      if (ringSize(region) <= webRingMin || !chance(webChance)) continue
      const before = linkDistances(goal)
      const passing = webPairs(region).filter((p) => {
        const trial = addLink(p.a, p.b, 'web')
        const shortcut = madeShortcut(before, isRouteRoom)
        removeLink(trial)
        return !shortcut
      })
      if (passing.length === 0) continue
      const web = shuffle(passing)[0]
      addLink(web.a, web.b, 'web')
      webs++
      queue.push(...web.squares)
    }
    return { rings, webs }
  }

  // =======================================================================
  // ============================== actions ================================
  // =======================================================================

  // 12. Daughters: each route room rolls once for a fork, then each good daughter that
  //     rejoined rolls once for one child. A child can also rejoin a good daughter.
  const firstGen = rollDaughters()
  const firstGrown = growGeneration(firstGen, (d) => routeTargets(d))
  const grownRooms = firstGrown.flatMap((d) => d.rooms)
  const secondGen = rollChildren(firstGrown)
  const secondGrown = growGeneration(secondGen, (d) =>
    [...routeTargets(d), ...grownRooms].filter((n) => n !== d.parent && n.props.side === d.route),
  )
  const goodForks = firstGrown.length + secondGrown.length
  const deadEnds = [...firstGen, ...secondGen].filter((d) => !d.good).length

  // 12b. Webbing: rings that are not the main loop roll for web links, and split rings roll
  //      again, until no ring over webRingMin rooms is left to roll.
  const webbing = growWebs()

  // 13. Inside and outside again, with the daughters in.
  const finalSides = findInside()

  // --- heat view ---
  /** @type {Map<string, number>} */
  let heat = heights
  if (heatView === 'distance') heat = goalFlood()
  if (heatView === 'inside') {
    heat = new Map()
    for (const key of finalSides.outside.keys()) heat.set(key, 0)
    for (const key of finalSides.inside) heat.set(key, 1)
  }
  if (heatView === 'fence') {
    heat = new Map()
    for (const key of fence) heat.set(key, 1)
  }
  showHeat(heat)

  console.log(
    `${combo.name} ${story.name} | tries: ${tries} | A: ${routeA.rooms} rooms | B: ${routeB.rooms} rooms | forks: ${goodForks} rejoin, ${deadEnds} dead ends | webs: ${webbing.webs} in ${webbing.rings} rings | inside: ${finalSides.inside.size} cells | distance: ${distance}`,
  )
  console.log('nodes:', graph.nodes.length, '| links:', graph.edges.length)
}
