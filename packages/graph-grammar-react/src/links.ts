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
    return true
  }
  const n = a.link ?? b.link ?? Math.max(0, ...g.rules.map((r) => r.link ?? 0)) + 1
  a.link = n
  b.link = n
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
  return true
}
