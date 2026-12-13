import { describe, it, expect } from 'vitest'
import type { Rule } from 'graph-grammar'
import { exprText } from '../src/components/editor/exprText.ts'

const lhs = [
  { id: 'n_aaaa', label: 'branchDead', props: {} },
  { id: 'n_bbbb', label: 'branchDead', props: {} },
] as Rule['lhs']['nodes']
const side = (from: string) => ({ from, key: 'rootPos' })

describe('expression text', () => {
  it('writes a gap bound as (|A − B| + n) × m + x, dropping defaults', () => {
    const gap = { gap: { a: side('n_aaaa'), b: side('n_bbbb') } }
    expect(exprText({ kind: 'randInt', min: { ...gap, add: 1 }, max: { ...gap, add: 1, mul: 2 } }, lhs)).toBe(
      'randInt(|branchDead·aaaa.rootPos − branchDead·bbbb.rootPos| + 1, ' +
        '(|branchDead·aaaa.rootPos − branchDead·bbbb.rootPos| + 1) × 2)',
    )
    expect(exprText({ kind: 'randInt', min: { ...gap, mul: { global: 'm' }, plus: -3 }, max: 9 }, lhs)).toBe(
      'randInt(|branchDead·aaaa.rootPos − branchDead·bbbb.rootPos| × ◆m − 3, 9)',
    )
  })

  it('writes the other kinds on one line', () => {
    expect(exprText({ kind: 'literal', value: 'hi' }, lhs)).toBe('"hi"')
    expect(exprText({ kind: 'global', name: 'pathLen', add: 1 }, lhs)).toBe('◆pathLen + 1')
    expect(exprText({ kind: 'copy', from: 'n_aaaa', key: 'pathPos' }, lhs)).toBe('copy branchDead·aaaa.pathPos')
    expect(exprText({ kind: 'increment', from: 'n_bbbb', key: 'left', by: -1 }, lhs)).toBe('branchDead·bbbb.left − 1')
    expect(exprText({ kind: 'randInt', min: { global: 'lo' }, max: { from: 'gone', key: 'k', add: 2 } }, lhs)).toBe(
      'randInt(◆lo, ?.k + 2)',
    )
  })
})
