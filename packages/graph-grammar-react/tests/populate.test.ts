import { describe, expect, it } from 'vitest'
import type { Graph } from 'graph-grammar'
import { describeArgs, diffGraphs, globalsView, graphProblems, nodeText, stackFrames } from '../src/populate.ts'

const SCRIPT_URL = 'blob:http://localhost:5173/1234-abcd'

const grid = (): Graph => ({
  nodes: [
    { id: 'a', label: 'start', props: { gx: 0, gy: 0 } },
    { id: 'b', label: 'loop', props: { gx: 1, gy: 0, side: 1 } },
  ],
  edges: [{ id: 'e1', source: 'a', target: 'b', label: 'cycle', props: {}, directed: false }],
})

describe('globalsView', () => {
  it('reads every global and writes only the writable ones', () => {
    const values = { difficulty: 3, progress: 0 }
    const g = globalsView(values, new Set(['progress']))
    expect(g.difficulty).toBe(3)
    g.progress = 0.5
    expect(values.progress).toBe(0.5)
    expect(() => (g.difficulty = 4)).toThrow('read-only')
    expect(() => (g.nope = 1)).toThrow('No global named')
    expect(() => delete g.progress).toThrow('cannot be removed')
    expect(values.difficulty).toBe(3)
  })
})

describe('stackFrames', () => {
  it('keeps only the frames in the script (Chrome form)', () => {
    const stack = [
      'Error: boom',
      `    at pick (${SCRIPT_URL}:40:11)`,
      `    at Array.map (<anonymous>)`,
      `    at populate (${SCRIPT_URL}:120:5)`,
      '    at runPopulate (http://localhost:5173/src/populate.ts:300:9)',
    ].join('\n')
    expect(stackFrames(stack, SCRIPT_URL)).toEqual([
      { fn: 'pick', line: 40, col: 11 },
      { fn: 'populate', line: 120, col: 5 },
    ])
  })

  it('reads the Firefox form and anonymous frames', () => {
    const stack = [`populate/pick@${SCRIPT_URL}:40:11`, `@${SCRIPT_URL}:7:1`].join('\n')
    expect(stackFrames(stack, SCRIPT_URL)).toEqual([
      { fn: 'pick', line: 40, col: 11 },
      { fn: '', line: 7, col: 1 },
    ])
  })

  it('gives nothing for no stack', () => {
    expect(stackFrames(undefined, SCRIPT_URL)).toEqual([])
  })
})

describe('describeArgs', () => {
  it('turns nodes into links and other values into text', () => {
    const [a, b] = grid().nodes
    expect(describeArgs(['cells:', 2, a])).toEqual([
      { text: 'cells:' },
      { text: ' ' },
      { text: '2' },
      { text: ' ' },
      { text: 'start (0, 0)', nodeId: 'a' },
    ])
    expect(
      describeArgs([[a, b]])
        .filter((p) => p.nodeId)
        .map((p) => p.nodeId),
    ).toEqual(['a', 'b'])
    expect(describeArgs([{ x: 1 }, undefined])).toEqual([{ text: '{"x":1}' }, { text: ' ' }, { text: 'undefined' }])
  })

  it('names a node with no grid cell by its id tail', () => {
    expect(nodeText({ id: 'n_abc123', label: 'goal', props: {} })).toBe('goal #c123')
  })
})

describe('diffGraphs', () => {
  it('counts what changed by id', () => {
    const base = grid()
    const after = grid()
    after.nodes[1].props.role = 'puzzle'
    after.nodes[1].props.side = -1
    after.nodes[0].label = 'field'
    after.nodes.push({ id: 'c', label: 'extra', props: {} })
    after.edges = [{ id: 'e2', source: 'a', target: 'c', label: '', props: {}, directed: false }]
    expect(diffGraphs(base, after, { progress: 0 }, { progress: 1 })).toEqual({
      propsChanged: 2,
      labelsChanged: 1,
      nodesAdded: 1,
      nodesRemoved: 0,
      linksAdded: 1,
      linksRemoved: 1,
      globalsChanged: 1,
    })
  })
})

describe('graphProblems', () => {
  it('passes a sound graph', () => {
    expect(graphProblems(grid())).toEqual([])
  })

  it('finds repeated ids and links to missing nodes', () => {
    const g = grid()
    g.nodes.push({ id: 'a', label: 'copy', props: {} })
    g.edges.push({ id: 'e9', source: 'a', target: 'gone', label: '', props: {}, directed: false })
    expect(graphProblems(g)).toEqual([
      'two nodes share the id “a”',
      'link “e9” points at a node that is not in the graph',
    ])
  })
})
