// ---- seeded PRNG (mulberry32) + small draw helpers — deterministic per seed ----
// Shared by the world generator and the dungeon generator so both draw from the same primitives
// (and a dungeon can be seeded independently of the world that hosts it).

/** A deterministic mulberry32 stream from a numeric seed. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** Pick a uniform-random element of `xs`. */
export const pick = <T>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]
/** A uniform integer in `[lo, hi]` (inclusive). */
export const int = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))
/** True with probability `p`. */
export const chance = (r: () => number, p: number) => r() < p
/** A Fisher–Yates shuffle (returns a new array). */
export function shuffle<T>(r: () => number, xs: T[]): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
