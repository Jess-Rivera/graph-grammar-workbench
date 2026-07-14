import { rn, re, lit } from 'graph-grammar'
import { beatModule } from '../kit.ts'

// A clue found AT the real scene (the home ground), not floating in a vacuum. The clue
// itself is a newly-discovered artifact (legitimately minted), but anchored to a place.
export default beatModule({
  key: 'in-discover-clue',
  title: 'Discover a clue',
  stage: 'inciting',
  requires: ['Investigation'],
  description: 'A clue at the scene reveals the shape of the problem — found at the real home ground and tied to it.',
  step: {
    action: 'examine',
    objective: 'comb the scene at the home ground for a first clue',
    completion: 'a clue reveals what is really going on',
    interaction: 'skillcheck',
    check: { skill: 'insight', difficulty: 'moderate' },
  },
  refs: [{ label: 'Location', role: 'home', edge: 'at' }],
  nodes: [rn('clue', 'Item', { setProps: { role: lit('clue'), 'role:clue': lit(true), name: lit('the first clue') } })],
  edges: [re('o', 'm', 'clue', { label: 'targets', directed: true })],
})
