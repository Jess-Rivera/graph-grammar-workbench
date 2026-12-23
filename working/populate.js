// @ts-check
/* eslint-disable no-unused-vars */
// Populate script for the Populate tab of the graph-grammar workbench.
//
// Save this file in VS Code, then click Run on the Populate tab. Run reads this
// file again, hands populate() a fresh copy of the imported graph, and shows the
// result. If populate() throws, the canvas goes back to the imported graph and
// the Console tab shows the error with its line.
//
// console.log output shows in the Console tab. Log a node, or an array of nodes,
// to get a link that selects it on the map.
//
// The helpers at the top of populate() are plain JS. Change or add to them.

/**
 * @typedef {{ id: string, label: string, props: Record<string, any>, x?: number, y?: number }} Node
 * @typedef {{ id: string, source: string, target: string, label: string, directed: boolean, props: Record<string, any> }} Link
 * @typedef {{ nodes: Node[], edges: Link[] }} Graph
 * @typedef {{ next(): number, int(lo: number, hi: number): number, float(lo: number, hi: number): number }} Rng
 */

// =======================================================================
// ============================== settings ===============================
// =======================================================================

/** @type {Record<string, any>} */
const STORY_WEIGHTS = {
  brawnOrBrain: { A: { encounter: 1, puzzle: 1, obstacle: 1 }, B: { encounter: 1, puzzle: 1, obstacle: 1 } },
  hub: { A: { encounter: 1, puzzle: 1, obstacle: 1 }, B: { encounter: 1, puzzle: 1, obstacle: 1 } },
  hiddenShortcut: { A: { encounter: 1, puzzle: 1, obstacle: 1 }, B: { encounter: 1, puzzle: 1, obstacle: 1 } },
  extremeDanger: { A: { encounter: 1, puzzle: 1, obstacle: 1 }, B: { encounter: 4, puzzle: 1, obstacle: 1 } },
  lockKey: { A: { encounter: 1, puzzle: 1, obstacle: 1 }, B: { encounter: 1, puzzle: 1, obstacle: 1 } },
  redHerringBoss: { A: { encounter: 1, puzzle: 1, obstacle: 1 }, B: { encounter: 1, puzzle: 1, obstacle: 1 } },
  oneWayShortcut: { A: { encounter: 1, puzzle: 1, obstacle: 1 }, B: { encounter: 1, puzzle: 1, obstacle: 1 } },
  openField: { A: { encounter: 1, puzzle: 1, obstacle: 1 }, B: { encounter: 1, puzzle: 1, obstacle: 1 } },
  puzzleChase: { A: { encounter: 1, puzzle: 0, obstacle: 1 }, B: { encounter: 1, puzzle: 0, obstacle: 1 } },
  simpleLockKey: { A: { encounter: 1, puzzle: 1, obstacle: 1 }, B: { encounter: 1, puzzle: 1, obstacle: 1 } },
}
/** @type {Record<string, any>} */
const KIND_WEIGHTS = {
  encounter: { elitePokemon: 1, rescue: 1, lost: 1, horde: 1 },
  obstacle: { ground: 1, wall: 1, air: 1 },
  puzzle: {
    logic: { weights: 1, kinds: { slidingBlocks: 1, lightsOut: 1, simonSays: 1 } },
    typeKnow: { weights: 1, kinds: { typeTotems: 1, typeOfferings: 1, immunityPlates: 1 } },
    movement: { weights: 1, kinds: { obstacleCourse: 1, fallingFloor: 1, knockback: 1, timedChests: 1 } },
    teamCheck: { weights: 1, kinds: { evoPlates: 1, dualTypeAltar: 1, statAltar: 1 } },
  },
}
/** @type {Record<string, any>} */
const KIND_MULT = {
  extremeDanger: {
    B: {
      encounter: { elitePokemon: 3 },
    },
  },
}

const UPGRADE_CHANCE = 0.35
// =======================================================================
// =======================================================================
// =======================================================================
/**
 * @param {object} input
 * @param {Graph} input.graph The working copy. Change it freely; the imported graph never changes.
 * @param {Record<string, any>} input.globals The run's globals. Writing a read-only or unknown one throws.
 * @param {Rng} input.rng Seeded with the grammar's seed, so the same graph gives the same result.
 */
export function populate({ graph, globals, rng }) {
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

  const start = graph.nodes.find((n) => n.label === 'start')
  const goal = graph.nodes.find((n) => n.label === 'goal')
  const gym = graph.nodes.find((n) => n.label === 'gym')
  if (!start || !goal || !gym) throw new Error('graph has no start, goal or gym')
  const story = start.props.story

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

  // `globals` holds the grammar's globals: globals.difficulty, globals.progress and so on.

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
    const n = { id: freshId('pn'), label, props: { ...props } }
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
    const e = { id: freshId('pe'), source: a.id, target: b.id, label, directed, props: {} }
    graph.edges.push(e)
    return e
  }

  /** Remove a link. @param {Link} l */
  const removeLink = (l) => removeWhere(graph.edges, (e) => e.id === l.id)

  // =======================================================================
  // ============================== populate functions =====================
  // =======================================================================

  /** @param {Node} n */
  const arcOf = (n) => (get(n, 'side') === get(start, 'routeASide') ? 'A' : 'B')

  /** Every room on the map right now: any node with a side. */
  const pathCells = () => cells((n) => exists(get(n, 'side')))

  /** @param {Node} n */
  const setRoomDefaultType = (n) => {
    n.props.roomType = 'encounter'
    n.props.roleKind = 'wildPokemon'
    n.props.kindVariant = null
  }
  /**
   * @param {string} arc
   * @param {string} role
   */
  const buildKindTable = (arc, role) => {
    const multipliers = KIND_MULT[story]?.[arc]?.[role] ?? {}
    const baseTable = { ...KIND_WEIGHTS[role] }

    for (const name of Object.keys(multipliers)) {
      const normal = baseTable[name] ?? 1

      if (typeof normal === 'number') {
        baseTable[name] = normal * multipliers[name]
      } else {
        baseTable[name] = { ...normal, weights: normal.weights * multipliers[name] }
      }
    }
    return baseTable
  }

  /** @param {Node} n */
  const upgradeRoom = (n) => {
    const arc = arcOf(n)
    const storyLean = STORY_WEIGHTS[story][arc]
    const role = rollDeep(storyLean)[0]
    const kind = rollDeep(buildKindTable(arc, role))

    n.props.roomUpgraded = true
    n.props.roomType = role
    n.props.roleKind = kind[0]
    n.props.kindVariant = kind[1] ?? null
  }

  /** @param {string} arc */
  const walkLoopNodes = (arc) => {
    let position = 0
    let current = start
    current.props.position = position
    position++
    let next = neighbours(current).find(
      (n) => !exists(n.props.position) && linkBetween(current, n)?.label && n.label === 'loop' && arcOf(n) === arc,
    )
    while (next) {
      current = next
      current.props.position = position
      position++
      next = neighbours(current).find(
        (n) => !exists(n.props.position) && linkBetween(current, n)?.label && n.label === 'loop' && arcOf(n) === arc,
      )
    }
  }

  /**
   * Roll a table whose entries are a weight, or { weights, kinds } for a sub-table.
   * Returns the names it passed through: ['horde'], or ['logic', 'slidingBlocks'].
   * @param {Record<string, any>} table
   * @returns {string[]}
   */
  const rollDeep = (table) => {
    const names = Object.keys(table)
    const weights = names.map((k) => (typeof table[k] === 'number' ? table[k] : table[k].weights))
    const name = pick(weights, names)
    const entry = table[name]
    return typeof entry === 'number' ? [name] : [name, ...rollDeep(entry.kinds)]
  }
  /** @param {Node} n */
  const puzzleMaker = (n) => {
    const arc = arcOf(n)
    const role = 'puzzle'
    const kind = rollDeep(buildKindTable(arc, role))

    n.props.roomType = role
    n.props.roleKind = kind[0]
    n.props.kindVariant = kind[1] ?? null
  }

  // ==== story placement ====

  const extremeDangerStory = () => {
    const specialEliteRoom = pathCells().find((n) => n.label === 'loop' && arcOf(n) === 'B' && n.props.position === 2)
    if (!specialEliteRoom) throw new Error('No valid node at Loop B Node 2')
    specialEliteRoom.props.roomType = 'encounter'
    specialEliteRoom.props.roleKind = 'elitePokemon'
    specialEliteRoom.props.kindVariant = 'dangerousElite'
    specialEliteRoom.props.storyPlaced = true
  }

  const oneWayShortcutStory = () => {
    const oneWayEntrance = pathCells().find((n) => n.props.position === 1 && arcOf(n) === 'B')
    if (!oneWayEntrance) throw new Error('No valid node at Route B position 1')

    const lastPosition = pathCells().filter((n) => n.label === 'loop' && arcOf(n) === 'B').length
    const oneWayExit = pathCells().find((n) => n.props.position === lastPosition && arcOf(n) === 'B')
    if (!oneWayExit) throw new Error('No valid node at last position on Route B')

    const linkEntry = linkBetween(start, oneWayEntrance)
    if (!linkEntry) throw new Error('No link from Start to Route B')
    linkEntry.source = start.id
    linkEntry.target = oneWayEntrance.id
    linkEntry.directed = true

    const linkExit = linkBetween(oneWayExit, goal)
    if (!linkExit) throw new Error('No link from last position on Route B to Goal')
    linkExit.source = oneWayExit.id
    linkExit.target = goal.id
    linkExit.directed = true
  }

  const hiddenShortcutStory = () => {
    const hiddenEntrance = pathCells().find((n) => n.props.position === 1 && arcOf(n) === 'B')
    if (!hiddenEntrance) throw new Error('No valid node at Route B position 1')

    const linkHiddenEntry = linkBetween(start, hiddenEntrance)
    if (!linkHiddenEntry) throw new Error('No link from Start to Route B')

    linkHiddenEntry.props.hidden = true
  }

  const lockKeyStory = () => {
    const lockedEntrance = pathCells().find((n) => n.props.position === 1 && arcOf(n) === 'B')
    if (!lockedEntrance) throw new Error('No valid node at Route B position 1')

    const lastPosition = pathCells().filter((n) => n.label === 'loop' && arcOf(n) === 'B').length
    const lockedExit = pathCells().find((n) => n.props.position === lastPosition && arcOf(n) === 'B')
    if (!lockedExit) throw new Error('No valid node at last position on Route B')

    const linkEntry = linkBetween(start, lockedEntrance)
    if (!linkEntry) throw new Error('No link from Start to Route B')
    linkEntry.props.locked = true
    linkEntry.props.lockID = 'lockKey'

    const linkExit = linkBetween(lockedExit, goal)
    if (!linkExit) throw new Error('No link from last position on Route B to Goal')
    linkExit.props.locked = true
    linkExit.props.lockID = 'lockKey'

    const keyRoom = shuffle(pathCells().filter((n) => arcOf(n) === 'A'))[0]
    keyRoom.props.hasKey = true
    keyRoom.props.lockID = 'lockKey'

    const treasurePosition = pathCells().find(
      (n) => n.props.position === Math.ceil(lastPosition / 2) && arcOf(n) === 'B',
    )
    if (!treasurePosition) throw new Error('No valid room found for treasure Position')
    treasurePosition.props.payday = true
    treasurePosition.props.storyPlaced = true

    console.log('key room:', keyRoom)
    console.log('treasure:', treasurePosition)
  }

  const simpleLockKeyStory = () => {
    const gymLink = linkBetween(goal, gym)
    if (!gymLink) throw new Error('No link from goal to gym')
    gymLink.props.locked = true
    gymLink.props.lockID = 'simpleLockKey'

    const gymKey = shuffle(pathCells())[0]
    gymKey.props.hasKey = true
    gymKey.props.lockID = 'simpleLockKey'
    gymKey.props.storyPlaced = true

    if (chance(0.5)) {
      gymKey.props.roomType = 'encounter'
      gymKey.props.roleKind = 'elitePokemon'
      gymKey.props.kindVariant = 'uberElite'
    } else {
      puzzleMaker(gymKey)
    }

    console.log('Uber or Puzzle:', gymKey.props.roleKind, 'at', gymKey)
  }

  const puzzleChaseStory = () => {
    const gymLinkPuzzle = linkBetween(goal, gym)
    if (!gymLinkPuzzle) throw new Error('No link from goal to gym')
    gymLinkPuzzle.props.locked = true
    gymLinkPuzzle.props.lockID = 'puzzleChaseKey'

    goal.label = 'puzzleGoal'
    goal.props.roomType = 'encounter'
    goal.props.roleKind = 'elitePokemon'
    goal.props.kindVariant = 'uberElite'
    goal.props.storyPlaced = true

    /** @param {string} arc */
    const routePuzzle = (arc) => {
      const routePath = pathCells().filter((n) => n.label === 'loop' && arcOf(n) === arc)
      const midPoint = Math.ceil(routePath.length / 2)

      const firstHalfRoom = shuffle(routePath.filter((n) => n.props.position <= midPoint))[0]
      puzzleMaker(firstHalfRoom)
      firstHalfRoom.props.storyPlaced = true
      firstHalfRoom.props.lockID = 'puzzleChaseKey'
      const secondHalfRoom = shuffle(routePath.filter((n) => n.props.position > midPoint))[0]
      puzzleMaker(secondHalfRoom)
      secondHalfRoom.props.storyPlaced = true
      secondHalfRoom.props.lockID = 'puzzleChaseKey'
    }

    routePuzzle('A')
    routePuzzle('B')
  }

  /** @type {Record<string, any>} */
  const SET_STORY = {
    extremeDanger: extremeDangerStory,
    oneWayShortcut: oneWayShortcutStory,
    hiddenShortcut: hiddenShortcutStory,
    lockKey: lockKeyStory,
    simpleLockKey: simpleLockKeyStory,
    puzzleChase: puzzleChaseStory,
  }

  // =======================================================================
  // =======================================================================
  // =======================================================================

  // =======================================================================
  // ============================== actions ================================
  // =======================================================================

  // --- variables for actions ---
  const activeStory = SET_STORY[story]
  let upgradedRooms = 0

  // --- set up the defaults on map ---
  for (const n of pathCells()) {
    setRoomDefaultType(n)
  }
  walkLoopNodes('A')
  walkLoopNodes('B')

  // --- place the story override ---
  if (activeStory) activeStory()

  // --- upgrade the rooms ---
  for (const n of pathCells()) {
    if (!n.props.storyPlaced && chance(UPGRADE_CHANCE)) {
      upgradeRoom(n)
      upgradedRooms++
    }
    console.log(arcOf(n), getAll(n, ['label', 'gx', 'gy', 'roomType', 'roleKind', 'kindVariant']))
  }

  const upgradedPercent = Math.round((upgradedRooms / pathCells().length) * 100)
  console.log(dist(start, goal, 'loop'))
  console.log(story, activeStory)

  console.log('Upgraded Rooms:', upgradedRooms, 'of', pathCells().length, '(' + upgradedPercent + '%)')
  console.log('story:', start?.props.story, '| path cells:', cells((n) => exists(n.props.side)).length)
  console.log('start and goal:', [start, goal])
}
