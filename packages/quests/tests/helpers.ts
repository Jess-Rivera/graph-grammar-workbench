import type { Graph, PropValue } from 'graph-grammar'

type NodeSpec = [id: string, label: string, props?: Record<string, PropValue>]
type EdgeSpec = [source: string, target: string, label: string]

export function mkGraph(nodes: NodeSpec[], edges: EdgeSpec[]): Graph {
  return {
    nodes: nodes.map(([id, label, props]) => ({ id, label, props: props ?? {} })),
    edges: edges.map(([source, target, label], i) => ({
      id: `e${i}`,
      source,
      target,
      label,
      directed: true,
      props: {},
    })),
  }
}

/** Giver --gives--> step0 --then--> step1 --then--> … (a small quest with recurring labels). */
export function chain(labels: string[]): Graph {
  const nodes: NodeSpec[] = [['g', 'Giver']]
  const edges: EdgeSpec[] = []
  let prev = 'g'
  let rel = 'gives'
  labels.forEach((label, i) => {
    const id = `s${i}`
    nodes.push([id, label])
    edges.push([prev, id, rel])
    prev = id
    rel = 'then'
  })
  return mkGraph(nodes, edges)
}

export const SAMPLE_CORPUS: Graph[] = [
  chain(['goto', 'kill', 'report']),
  chain(['goto', 'get', 'report']),
  chain(['goto', 'kill', 'search', 'report']),
  chain(['goto', 'kill', 'report']),
  chain(['goto', 'get', 'search', 'report']),
  chain(['goto', 'kill', 'get', 'report']),
]
