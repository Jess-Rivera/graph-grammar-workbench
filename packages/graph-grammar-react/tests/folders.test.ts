import { describe, expect, it } from 'vitest'
import { rule, type Grammar } from 'graph-grammar'
import { addFolder, deleteFolder, folderPaths, moveFolder, moveRuleTo, normPath, renameFolder } from '../src/folders.ts'

const mk = (groups: Array<string | undefined>): Grammar => ({
  id: 'g',
  name: 'g',
  rules: groups.map((group, i) =>
    rule({ name: `r${i}`, group, lhs: { nodes: [], edges: [] }, rhs: { nodes: [], edges: [] } }),
  ),
  config: { strategy: 'random', seed: 1, maxSteps: 10 },
  start: { nodes: [], edges: [] },
})
const groups = (g: Grammar) => g.rules.map((r) => r.group)

describe('rule folders', () => {
  it('tidies a typed path', () => {
    expect(normPath(' A / B ')).toBe('A/B')
    expect(normPath('A//B/')).toBe('A/B')
  })

  it('lists folders from the saved list, then from rules', () => {
    const g = mk(['B', 'A/C'])
    g.folders = ['Z']
    expect(folderPaths(g)).toEqual(['Z', 'B', 'A/C'])
  })

  it('adds an empty folder inside another', () => {
    const g = mk([])
    expect(addFolder(g, '', 'Branches')).toBe('Branches')
    expect(addFolder(g, 'Branches', ' Grow ')).toBe('Branches/Grow')
    expect(addFolder(g, '', '   ')).toBeNull()
    expect(g.folders).toEqual(['Branches', 'Branches/Grow'])
  })

  it('renames a folder with everything inside it', () => {
    const g = mk(['A', 'A/B', 'AB'])
    g.folders = ['A', 'A/B', 'A/Empty', 'AB']
    expect(renameFolder(g, 'A', 'X')).toBe('X')
    expect(groups(g)).toEqual(['X', 'X/B', 'AB'])
    expect(g.folders).toEqual(['X', 'X/B', 'X/Empty', 'AB'])
  })

  it('nests a folder in another, and back out', () => {
    const g = mk(['A', 'B/C'])
    expect(moveFolder(g, 'A', 'B')).toBe('B/A')
    expect(groups(g)).toEqual(['B/A', 'B/C'])
    expect(moveFolder(g, 'B/A', '')).toBe('A')
    expect(groups(g)).toEqual(['A', 'B/C'])
  })

  it('refuses to put a folder inside itself or where it already is', () => {
    const g = mk(['A/B'])
    expect(moveFolder(g, 'A', 'A/B')).toBeNull()
    expect(moveFolder(g, 'A', 'A')).toBeNull()
    expect(moveFolder(g, 'A/B', 'A')).toBeNull()
    expect(groups(g)).toEqual(['A/B'])
  })

  it('deleting a folder moves its rules and sub-folders up', () => {
    const g = mk(['A', 'A/B', 'A/B/C'])
    deleteFolder(g, 'A/B')
    expect(groups(g)).toEqual(['A', 'A', 'A/C'])
    expect(folderPaths(g)).toEqual(['A', 'A/C'])
    deleteFolder(g, 'A')
    expect(groups(g)).toEqual([undefined, undefined, 'C'])
  })

  it('moves a rule into a folder and out again', () => {
    const g = mk([undefined])
    expect(moveRuleTo(g, g.rules[0].id, 'A/B')).toBe(true)
    expect(g.rules[0].group).toBe('A/B')
    expect(moveRuleTo(g, g.rules[0].id, 'A/B')).toBe(false)
    expect(moveRuleTo(g, g.rules[0].id, '')).toBe(true)
    expect(g.rules[0].group).toBeUndefined()
  })
})
