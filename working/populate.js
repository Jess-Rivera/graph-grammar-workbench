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
// The shared helpers (node, at, pick, addNode...) come in as `helpers`, the same set the
// generate scripts get. They live in packages/graph-grammar-react/src/scriptHelpers.ts.

/**
 * @typedef {{ id: string, label: string, props: Record<string, any>, x?: number, y?: number }} Node
 * @typedef {{ id: string, source: string, target: string, label: string, directed: boolean, props: Record<string, any> }} Link
 * @typedef {{ nodes: Node[], edges: Link[] }} Graph
 * @typedef {{ next(): number, int(lo: number, hi: number): number, float(lo: number, hi: number): number }} Rng
 * @typedef {import('../packages/graph-grammar-react/src/scriptHelpers.ts').ScriptHelpers<Node, Link>} Helpers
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
 * @param {Helpers} input.helpers The shared helpers: node, at, pick, addNode and the rest.
 */
export function populate({ graph, globals, rng, helpers }) {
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

  const start = graph.nodes.find((n) => n.label === 'start')
  const goal = graph.nodes.find((n) => n.label === 'goal')
  const gym = graph.nodes.find((n) => n.label === 'gym')
  if (!start || !goal || !gym) throw new Error('graph has no start, goal or gym')
  const story = start.props.story

  // `globals` holds the grammar's globals: globals.difficulty, globals.progress and so on.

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
