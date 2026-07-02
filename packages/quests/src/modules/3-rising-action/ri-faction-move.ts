import { lit } from 'graph-grammar'
import { branchMatchModule, complicationTally, branchAvailableNacs } from '../kit.ts'

// GROUNDED FLOOR-FILLER — the last grounded complication, replacing the old generic
// "press through a setback" fallbacks. When every entity-grounded branch (a foe, a sealed way, a
// figure, a peril, …) is exhausted but the quest still owes complications to its floor, a real
// world FACTION throws its weight against the work — named, with its `bent` as the motive. Floor-
// gated and NAC-deferring to the richer branches (branchAvailableNacs), so it fires ONLY as the
// grounded last resort; guaranteed available (the world always has several factions, ≥ the floor),
// so the floor is always reachable with NO generic filler and no deadlock.
export default branchMatchModule({
  key: 'ri-faction-move',
  title: 'A faction moves against you',
  stage: 'rising',
  weight: 5,
  uncapped: true,
  repeatable: true,
  description:
    'A real world faction throws its weight against the quest — the grounded floor-filler when no more specific obstacle remains. The party CHOOSES how to answer: defy them, treat with them, or undercut them. Each faction stirs at most once.',
  prompt: 'how to answer the faction throwing its weight against the quest',
  match: {
    nodes: [
      { id: 'bloc', label: 'Faction', where: [{ key: 'stirred', op: 'absent' }], set: { stirred: lit(true) } },
      complicationTally('floor'),
    ],
    nac: branchAvailableNacs(),
  },
  about: { to: 'bloc', label: 'involves' },
  options: [
    {
      step: {
        action: 'defy',
        objective: 'defy the faction and press on regardless',
        completion: 'their pressure is faced down and the work goes on',
        interaction: 'decision',
      },
      motivation: { drive: 'to let nothing — least of all their politics — turn you from the task', toward: 'bloc' },
    },
    {
      step: {
        action: 'treat',
        objective: 'treat with the faction to buy their forbearance',
        completion: 'terms are struck and the faction stands aside',
        interaction: 'dialogue',
      },
      aux: { label: 'SkillCheck', props: { skill: lit('negotiation'), difficulty: lit('moderate') }, edge: 'check' },
      motivation: {
        drive: 'to keep their enmity from following you past this — better them placated than crossed',
        toward: 'bloc',
      },
    },
    {
      step: {
        action: 'undercut',
        objective: 'undercut the faction’s effort before it can bite',
        completion: 'their move is quietly spoiled',
        interaction: 'stealth',
      },
      motivation: {
        drive: 'to be rid of their interference without giving them a fight to rally around',
        toward: 'bloc',
      },
    },
  ],
})
