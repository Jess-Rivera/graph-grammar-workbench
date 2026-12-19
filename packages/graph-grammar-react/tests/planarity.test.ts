import { describe, expect, it } from 'vitest'
import type { Graph } from 'graph-grammar'
import { isPlanar } from '../src/planarity.ts'

/** Build a graph from an edge list over nodes 0..n-1. */
function g(n: number, edges: Array<[number, number]>): Graph {
  return {
    nodes: Array.from({ length: n }, (_, i) => ({ id: 'n' + i, label: 'X', props: {} })),
    edges: edges.map(([a, b], i) => ({
      id: 'e' + i,
      source: 'n' + a,
      target: 'n' + b,
      label: '',
      directed: true,
      props: {},
    })),
  }
}

// Small seeded PRNG so the shuffles are reproducible.
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

function shuffle<T>(a: T[], r: () => number): T[] {
  const b = a.slice()
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

/** Same graph with node ids relabelled, node order and edge order shuffled, and
 *  edge directions flipped at random: planarity must not change. */
function scramble(n: number, edges: Array<[number, number]>, seed: number): Graph {
  const r = rng(seed)
  const perm = shuffle(
    Array.from({ length: n }, (_, i) => i),
    r,
  )
  const e = shuffle(edges, r).map(([a, b]): [number, number] => (r() < 0.5 ? [perm[a], perm[b]] : [perm[b], perm[a]]))
  const graph = g(n, e)
  graph.nodes = shuffle(graph.nodes, r)
  return graph
}

const complete = (n: number) => {
  const e: Array<[number, number]> = []
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) e.push([i, j])
  return e
}
const cycle = (n: number, off = 0) =>
  Array.from({ length: n }, (_, i): [number, number] => [off + i, off + ((i + 1) % n)])
const K33: Array<[number, number]> = [0, 1, 2].flatMap((a) => [3, 4, 5].map((b): [number, number] => [a, b]))
const petersen: Array<[number, number]> = [
  ...cycle(5),
  ...Array.from({ length: 5 }, (_, i): [number, number] => [i, 5 + i]),
  ...Array.from({ length: 5 }, (_, i): [number, number] => [5 + i, 5 + ((i + 2) % 5)]),
]
// Wagner graph (Moebius ladder on 8): 8-cycle plus the 4 long diagonals. Non-planar, but sparse.
const wagner: Array<[number, number]> = [...cycle(8), [0, 4], [1, 5], [2, 6], [3, 7]]
// Heawood graph: 14-cycle plus chords i -> i+5 on even i. Non-planar, 21 links on 14 nodes.
const heawood: Array<[number, number]> = [
  ...cycle(14),
  ...[0, 2, 4, 6, 8, 10, 12].map((i): [number, number] => [i, (i + 5) % 14]),
]
const prism = (k: number): Array<[number, number]> => [
  ...cycle(k),
  ...cycle(k, k),
  ...Array.from({ length: k }, (_, i): [number, number] => [i, k + i]),
]
const grid = (w: number, h: number) => {
  const e: Array<[number, number]> = []
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x + 1 < w) e.push([y * w + x, y * w + x + 1])
      if (y + 1 < h) e.push([y * w + x, (y + 1) * w + x])
    }
  return e
}
const icosahedron: Array<[number, number]> = [
  [0, 1], [0, 2], [0, 3], [0, 4], [0, 5],
  [1, 2], [2, 3], [3, 4], [4, 5], [5, 1],
  [1, 6], [2, 6], [2, 7], [3, 7], [3, 8], [4, 8], [4, 9], [5, 9], [5, 10], [1, 10],
  [6, 7], [7, 8], [8, 9], [9, 10], [10, 6],
  [11, 6], [11, 7], [11, 8], [11, 9], [11, 10],
] // prettier-ignore

/** Random maximal planar graph: start from a triangle, keep dropping a new node
 *  into a random face and linking it to the face's three corners. */
function apollonian(n: number, seed: number) {
  const r = rng(seed)
  const edges: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 0],
  ]
  const faces: Array<[number, number, number]> = [
    [0, 1, 2],
    [0, 1, 2],
  ]
  for (let v = 3; v < n; v++) {
    const fi = Math.floor(r() * faces.length)
    const [a, b, c] = faces[fi]
    edges.push([v, a], [v, b], [v, c])
    faces.splice(fi, 1, [a, b, v], [b, c, v], [a, c, v])
  }
  return edges
}

describe('isPlanar', () => {
  it('knows the classic cases', () => {
    expect(isPlanar(g(5, complete(5)))).toBe(false)
    expect(isPlanar(g(6, K33))).toBe(false)
    expect(isPlanar(g(10, petersen))).toBe(false)
    expect(isPlanar(g(8, wagner))).toBe(false)
    expect(isPlanar(g(14, heawood))).toBe(false)
    expect(isPlanar(g(4, complete(4)))).toBe(true)
    expect(isPlanar(g(5, complete(5).slice(1)))).toBe(true) // K5 minus a link
    expect(isPlanar(g(6, K33.slice(1)))).toBe(true) // K3,3 minus a link
    expect(isPlanar(g(12, icosahedron))).toBe(true)
    expect(isPlanar(g(12, prism(6)))).toBe(true)
    expect(isPlanar(g(36, grid(6, 6)))).toBe(true)
    expect(isPlanar(g(0, []))).toBe(true)
  })

  it('ignores direction, repeated links and self-links', () => {
    expect(isPlanar(g(4, [...complete(4), [1, 0], [2, 2], [3, 1]]))).toBe(true)
    expect(isPlanar(g(6, [...K33, [3, 0], [1, 1]]))).toBe(false)
  })

  it('finds a non-planar part anywhere, including a separate piece', () => {
    // a planar grid with a K3,3 hung off one corner by a single link
    const k = K33.map(([a, b]): [number, number] => [a + 16, b + 16])
    expect(isPlanar(g(22, [...grid(4, 4), ...k, [0, 16]]))).toBe(false)
    // and as a disconnected second piece
    expect(isPlanar(g(22, [...grid(4, 4), ...k]))).toBe(false)
    // a subdivided K5 (every link split by a middle node) is still non-planar
    const sub = complete(5).flatMap(([a, b], i): Array<[number, number]> => [
      [a, 5 + i],
      [5 + i, b],
    ])
    expect(isPlanar(g(15, sub))).toBe(false)
  })

  it('agrees under any node order, link order and direction', () => {
    const cases: Array<[number, Array<[number, number]>, boolean]> = [
      [10, petersen, false],
      [8, wagner, false],
      [14, heawood, false],
      [12, icosahedron, true],
      [16, prism(8), true],
      [25, grid(5, 5), true],
    ]
    for (const [n, edges, want] of cases)
      for (let s = 1; s <= 40; s++) expect(isPlanar(scramble(n, edges, s)), `seed ${s}`).toBe(want)
  })

  it('random planar graphs stay planar, and stop being planar with a K3,3 inside', () => {
    for (let s = 1; s <= 150; s++) {
      const r = rng(s * 7919)
      const n = 6 + Math.floor(r() * 40)
      // maximal planar, then thin it out so the 3n - 6 shortcut never decides
      const planar = apollonian(n, s).filter(() => r() < 0.75)
      expect(isPlanar(scramble(n, planar, s)), `planar seed ${s}`).toBe(true)
      // splice a subdivided K3,3 onto six random nodes of it
      const pick = shuffle(
        Array.from({ length: n }, (_, i) => i),
        r,
      ).slice(0, 6)
      const extra: Array<[number, number]> = []
      let next = n
      for (const [a, b] of K33) {
        extra.push([pick[a], next], [next, pick[b]])
        next++
      }
      expect(isPlanar(scramble(next, [...planar, ...extra], s)), `K3,3 seed ${s}`).toBe(false)
    }
  })
})
