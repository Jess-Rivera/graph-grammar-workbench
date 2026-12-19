export interface Point {
  x: number
  y: number
}

/** One link drawn as a straight segment between two node ids. */
export interface Segment {
  a: string
  b: string
}

const side = (p: Point, q: Point, r: Point): number => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x))

/** Do segments p1-p2 and p3-p4 cross at a point inside both? Touching ends and
 *  collinear overlap do not count (links that share a node never cross). */
function cross(p1: Point, p2: Point, p3: Point, p4: Point): boolean {
  const d1 = side(p3, p4, p1)
  const d2 = side(p3, p4, p2)
  const d3 = side(p1, p2, p3)
  const d4 = side(p1, p2, p4)
  return d1 * d2 < 0 && d3 * d4 < 0
}

/**
 * How many pairs of links cross when each is drawn as a straight line between
 * its nodes. Links that share a node are skipped, as are self-links and links
 * whose node has no position. Compares every pair, so it is quadratic in the
 * link count; fine for map-sized graphs.
 */
export function countCrossings(segments: Segment[], pos: Map<string, Point>): number {
  const segs = segments.filter((s) => s.a !== s.b && pos.has(s.a) && pos.has(s.b))
  let n = 0
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i]
    for (let j = i + 1; j < segs.length; j++) {
      const t = segs[j]
      if (s.a === t.a || s.a === t.b || s.b === t.a || s.b === t.b) continue
      if (cross(pos.get(s.a)!, pos.get(s.b)!, pos.get(t.a)!, pos.get(t.b)!)) n++
    }
  }
  return n
}
