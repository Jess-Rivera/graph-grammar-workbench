import { rn, re, lit } from 'graph-grammar'
import { beatModule } from '../kit.ts'

// LATER EXPOSITION — exposition is not only a front-loaded preamble. In an investigation the
// story keeps OPENING UP as the party digs: each lead uncovered teaches them more. This beat fires
// in the RISING stage (mid-quest, not the opening), and only once there is a real lead to follow —
// it REQUIRES the `clue` the inciting stage turned up and INVOLVES the actual culprit, so the new
// understanding is grounded in what was already found and points at who the quest is really about.
// It mints a fresh `lore` fact (the new information uncovered) and marks the culprit `suspected`,
// leaving a trail the exposure climax builds toward. So exposition recurs, motivated and consequen-
// tial, rather than being assumed done after scene one.
export default beatModule({
  key: 'ex-follow-the-lead',
  title: 'Follow the lead',
  stage: 'rising',
  weight: 3,
  description:
    'Mid-quest exposition for an investigation: follow the clue already found to uncover more of the truth and narrow the matter toward the real culprit — grounded in the existing lead, leaving a trail the climax pays off.',
  step: {
    action: 'investigate',
    objective: 'follow the lead the first clue opened and piece together more of what is really going on',
    completion: 'a fresh thread of the truth comes to light, and the matter narrows toward who is behind it',
    interaction: 'skillcheck',
    check: { skill: 'insight', difficulty: 'moderate' },
  },
  refs: [
    { label: 'Item', role: 'clue', edge: 'requires' },
    { label: 'NPC', role: 'culprit', edge: 'involves', setProps: { suspected: lit(true) } },
  ],
  nodes: [
    rn('lore', 'Item', {
      setProps: { role: lit('lore'), 'role:lore': lit(true), name: lit('a fresh thread of the truth') },
    }),
  ],
  edges: [re('e_lore', 'm', 'lore', { label: 'triggers', directed: true })],
  motivation: { drive: 'to follow the thread to whoever is truly behind this', toward: 'ref1' },
})
