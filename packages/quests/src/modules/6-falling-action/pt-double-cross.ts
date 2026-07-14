import { lit } from 'graph-grammar'
import { branchMatchModule } from '../kit.ts'

// CONTESTED-PRIZE DOUBLE-CROSS — a falling-stage decision that arises ONLY when the world made
// two patrons covet the same relic (bindQuest seeds the rival `NPC{role:'collector'}` who
// `covets` the target). With the prize in hand, the party CHOOSES what to do with it. This is a
// GENUINELY BRANCHING fork — two of the options DIVERGE to their own separate endings rather than
// rejoining the spine:
//   • keep faith   → rejoins: hand it to your patron, return home (the quest's main End).
//   • renegotiate  → rejoins: squeeze a richer fee, then hand it over and return home.
//   • sell out     → DIVERGES: leave for the rival collector, hand it over there, and END at a
//                    distinct "betrayed the patron" terminal — you never return to the patron.
//   • haggle       → DIVERGES: run a bidding war and END at "sold to the highest bidder".
// Greed-on-greed becomes real player agency with consequences that change where the story ends.
export default branchMatchModule({
  key: 'pt-double-cross',
  title: 'Double-cross over the contested prize',
  stage: 'falling',
  requires: ['Speech'],
  weight: 7,
  description:
    'The prize is in hand and a rival collector covets it too — keep faith with your patron, squeeze a richer fee out of them, or sell it out from under them to the collector (haggling the price up). Arises only when the world made two patrons covet the same relic.',
  prompt: 'the contested prize is in hand — keep faith, renegotiate, or sell it out from under your patron',
  match: {
    nodes: [
      { id: 'collector', label: 'NPC', where: [{ key: 'role:collector', op: 'eq', value: true }] },
      // The patron is matched (preserved untouched) only so each option's MOTIVATION can be
      // directed AT them — making the party's shifting allegiance (keep faith vs. betray the same
      // patron they took the commission from) legible at the fork.
      { id: 'patron', label: 'NPC', where: [{ key: 'role:giver', op: 'eq', value: true }] },
      { id: 'prize', label: 'Item', where: [] },
    ],
    edges: [{ from: 'collector', to: 'prize', label: 'covets' }],
  },
  about: { to: 'collector', label: 'involves' },
  options: [
    {
      step: {
        action: 'keep-faith',
        objective: 'honour the commission and hand the prize to the patron who hired you',
        completion: 'the patron has their prize and your word is kept',
        interaction: 'decision',
      },
      motivation: { drive: 'to keep the word you gave when you first took their commission', toward: 'patron' },
    },
    {
      step: {
        action: 'renegotiate',
        objective: 'leverage the prize to squeeze a richer fee out of the patron before handing it over',
        completion: 'the patron pays more than they meant to, and gets their prize',
        interaction: 'skillcheck',
      },
      aux: { label: 'SkillCheck', props: { skill: lit('negotiation'), difficulty: lit('moderate') }, edge: 'check' },
      motivation: { drive: 'to wring fairer coin from a patron who can plainly pay more', toward: 'patron' },
    },
    {
      step: {
        action: 'sell-out',
        objective: 'turn your back on the patron and set out to sell the prize to the rival collector instead',
        completion: 'the die is cast — the prize is bound for the rival, not the patron',
        interaction: 'decision',
      },
      diverge: {
        steps: [
          {
            action: 'travel',
            objective: 'travel to the rival collector to make the sale',
            completion: 'the party reaches the collector, prize in hand',
            // Narrative bridge within this fork's own "betrayed the patron" tail — auto-advances
            // to the sale (the collector is off the beaten path; nothing on-map to walk to).
            interaction: 'system',
          },
          {
            action: 'sell',
            objective: 'hand the prize to the rival collector and take their coin',
            completion: 'coin changes hands; the deal is done',
            interaction: 'acquisition',
          },
        ],
        ending: {
          outcome: 'betrayed the patron',
          objective: 'the rival collector has the prize and you their coin — and your former patron for an enemy',
        },
      },
      motivation: {
        drive: 'the collector’s gold now outweighs any loyalty you owed — turn on the patron who hired you',
        toward: 'patron',
        shift: true,
      },
    },
    {
      step: {
        action: 'haggle',
        objective: 'play patron and collector against each other rather than simply deliver',
        completion: 'both buyers are at the table and the bidding is open',
        interaction: 'skillcheck',
      },
      aux: { label: 'SkillCheck', props: { skill: lit('negotiation'), difficulty: lit('hard') }, edge: 'check' },
      diverge: {
        steps: [
          {
            action: 'auction',
            objective: 'run the bidding war up between patron and collector',
            completion: 'the price is driven to a small fortune',
            interaction: 'skillcheck',
            check: { skill: 'negotiation', difficulty: 'moderate' },
          },
          {
            action: 'sell-highest',
            objective: 'sell the prize to the highest bidder and slip away with the coin',
            completion: 'the prize goes to whoever paid most',
            interaction: 'acquisition',
          },
        ],
        ending: {
          outcome: 'sold to the highest bidder',
          objective: 'you walk away rich, trusted by neither patron nor collector',
        },
      },
      motivation: {
        drive: 'to serve no interest but your own and let the highest bid decide where it goes',
        toward: 'collector',
        shift: true,
      },
    },
  ],
})
