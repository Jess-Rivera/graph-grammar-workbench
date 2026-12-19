import type { Grammar, Rule } from 'graph-grammar'

// ============================================================================
// Linked rules. Rules that share `Rule.link` (a number) are one decision: the
// first set you link is I, the next II, and so on. A set is a group, not a pair,
// so a decision with three outcomes links three rules.
// ============================================================================

const NUMERALS: Array<[number, string]> = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
]

/** 1 gives `I`, 4 gives `IV`, 14 gives `XIV`. */
export function toRoman(n: number): string {
  let left = Math.floor(n)
  if (left < 1) return String(n)
  let out = ''
  for (const [value, text] of NUMERALS) {
    while (left >= value) {
      out += text
      left -= value
    }
  }
  return out
}

/** The other rules in this rule's link set. */
export function linkedWith(g: Grammar, rule: Rule): Rule[] {
  if (rule.link === undefined) return []
  return g.rules.filter((r) => r.link === rule.link && r.id !== rule.id)
}

/** Link two rules. They join whichever set either is already in; two unlinked
 *  rules start a new set. Returns false if nothing changed. */
export function linkRules(g: Grammar, aId: string, bId: string): boolean {
  const a = g.rules.find((r) => r.id === aId)
  const b = g.rules.find((r) => r.id === bId)
  if (!a || !b || a === b) return false
  if (a.link !== undefined && a.link === b.link) return false
  if (a.link !== undefined && b.link !== undefined) {
    // two sets meet: fold b's set into a's
    const from = b.link
    for (const r of g.rules) if (r.link === from) r.link = a.link
    tidyLinks(g)
    return true
  }
  const n = a.link ?? b.link ?? Math.max(0, ...g.rules.map((r) => r.link ?? 0)) + 1
  a.link = n
  b.link = n
  tidyLinks(g)
  return true
}

/** Take one rule out of its set. A set left with one rule is no set, so that rule is freed too. */
export function unlinkRule(g: Grammar, ruleId: string): boolean {
  const r = g.rules.find((x) => x.id === ruleId)
  if (!r || r.link === undefined) return false
  const n = r.link
  r.link = undefined
  const rest = g.rules.filter((x) => x.link === n)
  if (rest.length === 1) rest[0].link = undefined
  tidyLinks(g)
  return true
}

/** Keep link numbers packed: a set with one rule is freed, and the sets that
 *  remain are renumbered 1, 2, 3... in their old order. So if I and II exist and I
 *  goes away, II becomes I and II is free again. Call after anything that can
 *  remove a rule from a set. Returns true if any number changed. */
export function tidyLinks(g: Grammar): boolean {
  let changed = false
  const count = new Map<number, number>()
  for (const r of g.rules) if (r.link !== undefined) count.set(r.link, (count.get(r.link) ?? 0) + 1)
  for (const r of g.rules)
    if (r.link !== undefined && count.get(r.link)! < 2) {
      r.link = undefined
      changed = true
    }
  const used = [...new Set(g.rules.flatMap((r) => (r.link === undefined ? [] : [r.link])))].sort((x, y) => x - y)
  const next = new Map(used.map((old, i) => [old, i + 1]))
  for (const r of g.rules)
    if (r.link !== undefined && next.get(r.link) !== r.link) {
      r.link = next.get(r.link)
      changed = true
    }
  return changed
}
