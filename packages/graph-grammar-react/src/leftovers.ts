import type { PatternGraph, Rule } from 'graph-grammar'

// ============================================================================
// Leftovers: parts of a rule the engine never reads, usually carried over when
// a rule is duplicated and its nodes replaced. They do nothing, but the editor
// cannot show most of them (a relation is listed under its first node, and that
// node is gone), so they are listed here with a way to remove them.
// ============================================================================

export interface Leftover {
  /** Stable within one scan, for React keys. */
  key: string
  /** One line for the Inspector and the rule-row tooltip. */
  text: string
  /** Delete this leftover from the rule (mutates it). */
  remove: (rule: Rule) => void
}

type PatternItem = { id: string; label?: string; setProps?: Record<string, unknown> }

function patternName(rule: Rule, pattern: PatternGraph): string {
  if (pattern === rule.lhs) return 'LHS'
  return `NAC ${(rule.nac ?? []).indexOf(pattern) + 1}`
}

function nodeName(pattern: PatternGraph, id: string): string {
  const n = pattern.nodes.find((x) => x.id === id)
  return n ? n.label || '?' : 'missing node'
}

/** Every leftover in a rule, LHS first, then NACs, then mappings. */
export function findLeftovers(rule: Rule): Leftover[] {
  const out: Leftover[] = []
  const patterns = [rule.lhs, ...(rule.nac ?? [])]

  for (const pattern of patterns) {
    const where = patternName(rule, pattern)
    const ids = new Set(pattern.nodes.map((n) => n.id))
    for (const rel of pattern.relations ?? []) {
      if (ids.has(rel.a) && ids.has(rel.b)) continue
      const value =
        rel.value === undefined
          ? ''
          : typeof rel.value === 'number'
            ? ` ${rel.value}`
            : 'expr' in rel.value
              ? ` =${rel.value.expr}`
              : ` ◆${rel.value.global}`
      out.push({
        key: `rel:${where}:${rel.a}:${rel.b}:${rel.aKey}:${rel.op}:${rel.bKey}`,
        text: `${where} relation “${rel.aKey || '?'} ${rel.op} ${rel.bKey || '?'}${value}” names a node not in this ${where} (${nodeName(pattern, rel.a)} → ${nodeName(pattern, rel.b)})`,
        remove: () => {
          const list = pattern.relations
          if (!list) return
          const i = list.indexOf(rel)
          if (i >= 0) list.splice(i, 1)
          if (list.length === 0) delete pattern.relations
        },
      })
    }
    const items: [string, PatternItem[]][] = [
      ['node', pattern.nodes as PatternItem[]],
      ['edge', pattern.edges as PatternItem[]],
    ]
    for (const [kind, list] of items) {
      for (const item of list) {
        const keys = Object.keys(item.setProps ?? {})
        if (keys.length === 0) continue
        out.push({
          key: `set:${where}:${item.id}`,
          text: `${where} ${kind} “${item.label || '?'}” has Set properties (${keys.join(', ')}); only the RHS writes`,
          remove: () => {
            delete item.setProps
          },
        })
      }
    }
  }

  const lhsIds = new Set(rule.lhs.nodes.map((n) => n.id))
  const rhsIds = new Set(rule.rhs.nodes.map((n) => n.id))
  for (const m of rule.morphism ?? []) {
    if (lhsIds.has(m.lhsNodeId) && rhsIds.has(m.rhsNodeId)) continue
    out.push({
      key: `map:${m.lhsNodeId}:${m.rhsNodeId}`,
      text: 'A mapping line points at a node that no longer exists',
      remove: (r) => {
        r.morphism = (r.morphism ?? []).filter((x) => x !== m)
      },
    })
  }
  for (const e of rule.embedding ?? []) {
    if (lhsIds.has(e.lhsNodeId)) continue
    out.push({
      key: `emb:${e.lhsNodeId}`,
      text: `An embedding (${e.strategy}) is set for an LHS node that no longer exists`,
      remove: (r) => {
        r.embedding = (r.embedding ?? []).filter((x) => x !== e)
      },
    })
  }
  return out
}

/** Remove every leftover. Returns how many were removed. */
export function removeLeftovers(rule: Rule): number {
  const found = findLeftovers(rule)
  for (const l of found) l.remove(rule)
  return found.length
}
