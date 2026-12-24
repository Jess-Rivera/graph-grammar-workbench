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
const loop = 6
const loopMax = 6
const gymMap = 9
const gymMax = 9
const distMin = 14
const distMax = 30
const towardWeight = 4
const awayWeight = 1
const straightWeightMult = 0.6
const maxSteps = 200
const margin = 5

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
  // ============================== map setup ======== =====================
  // =======================================================================
  // --- map setup variables ---
  // ---------------------------
  const progress = ((loop - 1) * gymMax + gymMap - 1) / (loopMax * gymMax - 1)
  const distance = Math.round(distMin + progress * (distMax - distMin))
  const start = addNode('start', { gx: 0, gy: 0 })
  const goalX = randInt(-distance, distance)
  let goalY = distance - Math.abs(goalX)
  if (chance(0.5)) goalY = -goalY
  const goal = addNode('goal', { gx: goalX, gy: goalY })
  const gymSide = shuffle(DIRECTIONS)[0]
  const gym = addNode('gym', { gx: goalX + gymSide.x, gy: goalY + gymSide.y })
  addLink(goal, gym, 'Gym', true)
  /** @type {{ gx: number, gy: number } | undefined} */
  let lastStep = { gx: 0, gy: 0 }
  let currentRoom = start
  let roomStepCount = 0
  const boundingBox = {
    leftEdge: Math.min(start.props.gx, goal.props.gx) - margin,
    rightEdge: Math.max(start.props.gx, goal.props.gx) + margin,
    topEdge: Math.max(start.props.gy, goal.props.gy) + margin,
    bottomEdge: Math.min(start.props.gy, goal.props.gy) - margin,
  }

  // --- set base graph ---
  // ----------------------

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

  const goalFlood = () => {
    const distances = new Map()
    distances.set(`${goal.props.gx},${goal.props.gy}`, 0)
    const queue = [{ gx: goal.props.gx, gy: goal.props.gy }]
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i]
      const cellValue = distances.get(`${cell.gx},${cell.gy}`)

      for (const d of DIRECTIONS) {
        const gx = cell.gx + d.x
        const gy = cell.gy + d.y
        const key = `${gx},${gy}`
        if (!inBox(gx, gy) || distances.has(key) || at(gx, gy)) continue
        distances.set(key, cellValue + 1)
        queue.push({ gx, gy })
      }
    }
    return distances
  }

  // /** @param {Node} n @param {{x: number, y: number}} d */
  /* 
  const closerToGoal = (n , d) => {
    const checkCurrent = distanceToGoal(n.props.gx, n.props.gy)
    const checkOpen = distanceToGoal(n.props.gx + d.x, n.props.gy + d.y)
    return checkOpen < checkCurrent
  } */

  /** @param {Node} n */
  const openSpots = (n) => {
    return DIRECTIONS.filter((d) => !at(n.props.gx + d.x, n.props.gy + d.y))
  }

  /** @param {Node} n */
  const takeStep = (n) => {
    const distances = goalFlood()
    const lastDirection = { x: n.props.gx - lastStep.gx, y: n.props.gy - lastStep.gy }
    const openNextStep = openSpots(n).filter((d) => distances.has(`${n.props.gx + d.x},${n.props.gy + d.y}`))
    const nextStepChecksList = []
    let smallest = Infinity
    for (const d of openNextStep) {
      const key = `${n.props.gx + d.x},${n.props.gy + d.y}`
      if (distances.get(key) < smallest) smallest = distances.get(key)
    }
    for (const d of openNextStep) {
      const key = `${n.props.gx + d.x},${n.props.gy + d.y}`
      const checksCloser = distances.get(key) === smallest
      const checksStraight = d.x === lastDirection.x && d.y === lastDirection.y
      nextStepChecksList.push({ d, closer: checksCloser, straight: checksStraight })
    }
    const weights = []
    const directions = []
    for (const entry of nextStepChecksList) {
      let weight = 0
      if (entry.closer) weight = towardWeight
      else weight = awayWeight
      if (entry.straight) weight = weight * straightWeightMult
      weights.push(weight)
      directions.push(entry.d)
    }

    const nextStep = pick(weights, directions)
    const room = addNode('loop', { gx: n.props.gx + nextStep.x, gy: n.props.gy + nextStep.y, side: 'A' })
    addLink(n, room, 'routeA')
    lastStep = { gx: n.props.gx, gy: n.props.gy }
    return room
  }

  const walkToGoal = () => {
    while (
      distanceToGoal(currentRoom.props.gx, currentRoom.props.gy) > 1 &&
      maxSteps > roomStepCount &&
      openSpots(currentRoom).length > 0
    ) {
      currentRoom = takeStep(currentRoom)
      roomStepCount++
    }
    showHeat(goalFlood())
    if (distanceToGoal(currentRoom.props.gx, currentRoom.props.gy) === 1) addLink(currentRoom, goal, 'routeA')
  }

  // =======================================================================
  // ============================== generate functions =====================
  // =======================================================================

  // =======================================================================
  // ============================== actions ================================
  // =======================================================================

  walkToGoal()
  console.log('nodes:', graph.nodes.length, '| links:', graph.edges.length)
}
