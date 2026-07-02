import { type BeatDescriptor } from '../kit.ts'
import { modules as REFINED } from './refined.ts'
import { modules as GROUNDED } from './grounded.ts'
import exEstablishStakes from './ex-establish-stakes.ts'
import exForeshadow from './ex-foreshadow.ts'
import exFollowTheLead from './ex-follow-the-lead.ts'
import { modules as WORD_ON_THE_ROAD } from './ex-word-on-the-road.ts'

// EXPOSITION layer — optional world-framing beats. The core already seeds the
// Giver + the accept step, so these add colour before the hook: establish the
// ordinary world, foreshadow the trouble. Atomic: each appends ONE step.
// One generic beat per file (./ex-*.ts); the grounded/refined sets stay grouped.
export const modules: BeatDescriptor[] = [
  exEstablishStakes,
  exForeshadow,
  // world-grounded openings — match the real patron / home / factions (preferred over
  // the two generic fallbacks above).
  ...GROUNDED,
  // multi-level exposition (investigate/explore) — fill the refined exposition sub-stages.
  ...REFINED,
  // LATER exposition — exposition that recurs mid-quest (rising stage) as an investigation
  // uncovers more of the truth; gated on the clue already found, narrowing toward the culprit.
  exFollowTheLead,
  // LATER exposition, generalised — travellers bring grounded word of the real danger waiting at a
  // perilous place ahead; the player heeds it, presses for the whole story (more lore), or dismisses it.
  ...WORD_ON_THE_ROAD,
]
