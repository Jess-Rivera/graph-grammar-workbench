import { lit } from 'graph-grammar'
import { matchModule, branchMatchModule, type BeatDescriptor } from '../kit.ts'

// VENGEANCE — a slay/hunt quest that is really a REVENGE, grounded in a remembered WRONG.
//
// Worldgen sometimes seeds a `grudge` edge (an aggrieved patron -grudge-> the foe who wronged them,
// carrying the deed as `note`). bindQuest then binds that patron as the giver and that foe as the
// quarry, so the grudge edge sits between role:giver and the target — a memory of a prior interaction
// that the quest is built to settle. These beats MATCH that edge (so they fire ONLY on a revenge
// premise) and turn the hunt into something with weight and a CHOICE of how it ends:
//
//   • THE OLD WRONG (inciting) — the memory hardens into purpose; the vengeance motive is made plain.
//   • THE RECKONING (falling)  — with the deed done, how does it settle? Three genuinely different
//     ends: take grim satisfaction (rejoin), discover too late the wrong was a lie (diverge → regret),
//     or spare the wrongdoer's kin and break the cycle (diverge → a different peace).
//
// Morally grey, varied payoffs, and rare — only when the world remembered a wrong worth avenging.
export const modules: BeatDescriptor[] = [
  matchModule({
    key: 'vg-the-memory',
    title: 'The old wrong',
    stage: 'inciting',
    weight: 5,
    uncapped: true,
    requires: ['Dialogue'],
    description:
      'A revenge quest opens on the memory it is built to settle: the wrong the quarry did the patron, fresh and cold in mind. Matches the seeded grudge edge between the giver and the foe, so it fires only on a vengeance premise.',
    step: {
      action: 'remember',
      objective: 'let the old wrong harden into purpose before you set out after the one who did it',
      completion: 'the memory is a blade now, and it has a name',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        { id: 'giver', label: 'NPC', where: [{ key: 'role:giver', op: 'eq', value: true }] },
        { id: 'foe', label: 'Foe', where: [] },
      ],
      edges: [{ from: 'giver', to: 'foe', label: 'grudge' }],
    },
    // Grounded on the aggrieved patron (you steel yourself at their side, the wrong named between you)
    // as well as the quarry it hardens against — so it plays as a talk, not a locationless auto-advance.
    links: [
      { to: 'giver', label: 'involves' },
      { to: 'foe', label: 'targets' },
    ],
    motivation: { drive: 'to make the one who wronged you answer for it in full', toward: 'foe' },
  }),

  branchMatchModule({
    key: 'vg-reckoning',
    title: 'The reckoning',
    stage: 'falling',
    requires: ['Dialogue'],
    weight: 8,
    description:
      'The deed is done — and a vengeance settles in more than one way. Take grim satisfaction in the wrong repaid, learn too late that the wrong was twisted in the telling, or spare the wrongdoer’s kin and let the cycle of blood end with you. Matches the grudge, so it only follows a revenge.',
    prompt: 'the wrong is repaid — but how does it sit with you?',
    match: {
      nodes: [
        { id: 'giver', label: 'NPC', where: [{ key: 'role:giver', op: 'eq', value: true }] },
        { id: 'foe', label: 'Foe', where: [] },
      ],
      edges: [{ from: 'giver', to: 'foe', label: 'grudge' }],
    },
    about: { to: 'foe', label: 'involves' },
    options: [
      {
        step: {
          action: 'avenge',
          objective: 'carry the wrongdoer’s end back to the one they wronged — the debt of blood repaid in full',
          completion: 'the wrong is answered; the grudge is laid to rest, if cold',
          interaction: 'decision',
        },
        motivation: { drive: 'to see an old wrong repaid to the last measure', toward: 'giver' },
      },
      {
        step: {
          action: 'reckon-lie',
          objective: 'piece together, too late, that the wrong was twisted in the telling — and the blood is yours now',
          completion: 'the vengeance was built on a lie; there is no taking it back',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('insight'), difficulty: lit('moderate') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'a vengeance built on a lie',
            objective: 'the deed cannot be undone, and the truth of it will follow you',
          },
        },
        motivation: { drive: 'to know, at last, whether the wrong was even real', toward: 'foe', shift: true },
      },
      {
        step: {
          action: 'break-cycle',
          objective: 'stay your hand from the wrongdoer’s kin — refuse to pass the same grief on, and let it end',
          completion: 'the cycle of vengeance breaks here, with you',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'broke the cycle of vengeance',
            objective: 'the debt is unpaid in full, but no new wrong is born of it; the feud dies with the deed',
          },
        },
        motivation: {
          drive: 'to show the mercy you yourself were denied, and stop the wheel of blood',
          toward: 'foe',
          shift: true,
        },
      },
    ],
  }),
]
