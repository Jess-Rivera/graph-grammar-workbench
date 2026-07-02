// ============================================================================
// Weisfeiler–Lehman color-refinement signature — a permutation-invariant,
// id-independent digest of a labelled directed graph. Shared by:
//   • induction/canon.ts  — frequency-merge key for productions
//   • eval/dedup.ts        — uniqueness/novelty hashing
//
// WL is an *incomplete* graph invariant (rare non-isomorphic graphs can collide),
// so novelty checking confirms WL-equal candidates with an exact VF2 match. For
// bucketing duplicates and merging productions it is more than sufficient.
// ============================================================================

export interface MiniNode {
  id: string
  /** Initial color — a label or kind. */
  color: string
}

export interface MiniEdge {
  source: string
  target: string
  label: string
  directed: boolean
}

/** FNV-1a, 32-bit, hex. Deterministic and dependency-free. */
export function fnv1a(str: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}

/**
 * Compute a WL signature. `rounds` rounds of neighborhood color refinement, then
 * a graph-level digest over the sorted multiset of final node colors plus the
 * sorted multiset of edge (direction,label) tuples and the node/edge counts.
 */
export function wlSignature(nodes: MiniNode[], edges: MiniEdge[], rounds = 2): string {
  let colors = new Map<string, string>(nodes.map((n) => [n.id, n.color]))

  // Incident descriptors per node: (orientation, edge-label, other-endpoint).
  const inc = new Map<string, Array<{ tag: string; other: string }>>()
  for (const n of nodes) inc.set(n.id, [])
  for (const e of edges) {
    inc.get(e.source)?.push({ tag: e.directed ? `>${e.label}` : `-${e.label}`, other: e.target })
    inc.get(e.target)?.push({ tag: e.directed ? `<${e.label}` : `-${e.label}`, other: e.source })
  }

  for (let r = 0; r < rounds; r++) {
    const next = new Map<string, string>()
    for (const n of nodes) {
      const nbr = (inc.get(n.id) ?? []).map((d) => `${d.tag}:${colors.get(d.other) ?? '?'}`).sort()
      next.set(n.id, fnv1a(`${colors.get(n.id) ?? '?'}|${nbr.join(',')}`))
    }
    colors = next
  }

  const nodeColors = [...colors.values()].sort()
  const edgeSig = edges.map((e) => `${e.directed ? '>' : '-'}${e.label}`).sort()
  return fnv1a(`n${nodes.length}|e${edges.length}|${nodeColors.join(',')}|${edgeSig.join(',')}`)
}
