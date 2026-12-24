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
  // Add and remove nodes with the change helpers below so node() keeps up.

  /** @type {Map<string, Node>} */
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))

  /** The node with this id, or undefined. @param {string} id */
  const node = (id) => byId.get(id)

  /** Every node where fn(n) is true; every node when there is no fn. @param {(n: Node) => boolean} [fn] */
  const cells = (fn = () => true) => graph.nodes.filter(fn)

  /** The node at a grid cell, or undefined. @param {number} gx @param {number} gy */
  const at = (gx, gy) => graph.nodes.find((n) => n.props.gx === gx && n.props.gy === gy)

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
    return n
  }

  /** Remove a node and every link that touches it. @param {Node} n */
  const removeNode = (n) => {
    removeWhere(graph.edges, (e) => e.source === n.id || e.target === n.id)
    removeWhere(graph.nodes, (m) => m.id === n.id)
    byId.delete(n.id)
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
   */
  const flood = (sources, useFence) => {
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

  // --- heat view ---
  /** @type {Map<string, number>} */
  let heat = heights
  if (heatView === 'distance') heat = goalFlood()
  if (heatView === 'inside') {
    heat = new Map()
    for (const key of outside.keys()) heat.set(key, 0)
    for (const key of inside) heat.set(key, 1)
  }
  if (heatView === 'fence') {
    heat = new Map()
    for (const key of fence) heat.set(key, 1)
  }
  showHeat(heat)

  // =======================================================================
  // ============================== generate functions =====================
  // =======================================================================

  // =======================================================================
  // ============================== actions ================================
  // =======================================================================

  console.log(
    `${combo.name} | tries: ${tries} | A: ${routeA.rooms} rooms | B: ${routeB.rooms} rooms | inside: ${inside.size} cells | distance: ${distance}`,
  )
  console.log('nodes:', graph.nodes.length, '| links:', graph.edges.length)
}
