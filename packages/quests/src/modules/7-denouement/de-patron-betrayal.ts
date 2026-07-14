import { lit } from 'graph-grammar'
import { branchMatchModule, subSlotLabel } from '../kit.ts'

// PATRON BETRAYAL — a DYNAMIC denouement gate that breaks the clean three-act close.
//
// On a return-to-patron quest (fetch/heist), worldgen pre-resolves the player's standing with the
// patron: when it is below the betrayal threshold it stamps `willBetray` on the giver. Then, at the
// hand-over, rather than pay, the patron springs an ambush to take the prize for nothing — and the
// party must answer. Most answers DIVERGE to their own ending: the quest does not simply "end", it
// kicks off a fresh round of conflict with a patron who is now an enemy.
//
//   • cut your way free  → DIVERGE: escape with the prize; the patron (and their faction) are now your
//                          enemies — "this is not over".
//   • give up the prize  → rejoin the main close: you live, robbed and unpaid (the patron stole it).
//   • turn the tables     → DIVERGE: you saw it coming; the would-be betrayer pays in full and in fear.
//
// Gated on `willBetray`, which is only set on the low-standing tail of fetch/heist quests, so betrayal
// is a probabilistic surprise, not a fixture — successive quests of the same type stay novel. It takes
// the SETTLEMENT sub-slot in place of de-claim-due (which is NAC'd off when a willBetray patron is
// present), so a betrayed hand-over pays out in conflict, not coin.
export default branchMatchModule({
  key: 'de-patron-betrayal',
  title: 'The patron’s betrayal',
  stage: 'denouement',
  slotLabel: subSlotLabel('denouement', 'settlement'),
  requires: ['Combat'], // answering an ambush — at least one path is a fight
  weight: 12,
  description:
    'When the player’s standing with the patron is low (worldgen stamps willBetray on the giver), the hand-over turns into an ambush: rather than pay, the patron tries to take the prize for nothing. The party answers — fight free (and make a new enemy), surrender the prize, or turn the trap back on the betrayer. Most answers fork to their own ending, opening a fresh round of conflict.',
  prompt: 'the patron springs an ambush at the hand-over rather than pay — how do you answer?',
  match: {
    nodes: [
      {
        id: 'patron',
        label: 'NPC',
        where: [
          { key: 'role:giver', op: 'eq', value: true },
          { key: 'willBetray', op: 'eq', value: true },
        ],
      },
    ],
  },
  about: { to: 'patron', label: 'involves' },
  options: [
    {
      step: {
        action: 'fight-free',
        objective: 'cut your way out of the ambush and keep the prize the patron tried to steal',
        completion: 'you break clear, prize still in hand',
        interaction: 'combat',
      },
      diverge: {
        steps: [
          {
            action: 'vanish',
            objective: 'slip the patron’s hirelings and disappear with the prize',
            completion: 'you are gone, the prize yours, the patron raging',
            // Narrative bridge into this fork's own ending — auto-advances to the divergent close.
            interaction: 'system',
          },
        ],
        ending: {
          outcome: 'fought free of the patron’s ambush',
          objective: 'the prize is yours — and the patron and their faction are now your enemies; this is not over',
        },
      },
      motivation: {
        drive: 'to keep what you bled for and make a treacherous patron rue the ambush',
        toward: 'patron',
        shift: true,
      },
    },
    {
      step: {
        action: 'surrender',
        objective: 'give up the prize to the patron’s blades and walk away with your life',
        completion: 'the patron has the prize, you have nothing — but you live to settle it later',
        interaction: 'decision',
      },
      motivation: { drive: 'to live to fight another day, even cheated of your due', toward: 'patron' },
    },
    {
      step: {
        action: 'turn-tables',
        objective: 'turn the ambush back on the patron — you saw the betrayal coming',
        completion: 'the trap is sprung on the one who set it',
        interaction: 'skillcheck',
      },
      aux: { label: 'SkillCheck', props: { skill: lit('insight'), difficulty: lit('hard') }, edge: 'check' },
      diverge: {
        steps: [
          {
            action: 'extort',
            objective: 'wring your full pay — and more — from the patron now at your mercy',
            completion: 'the would-be betrayer pays dear for their treachery',
            interaction: 'skillcheck',
            check: { skill: 'intimidation', difficulty: 'moderate' },
          },
        ],
        ending: {
          outcome: 'turned the patron’s betrayal against them',
          objective: 'the betrayer pays in full and in fear; you leave richer, and feared',
        },
      },
      motivation: { drive: 'to make betrayal cost the betrayer everything', toward: 'patron', shift: true },
    },
  ],
})
