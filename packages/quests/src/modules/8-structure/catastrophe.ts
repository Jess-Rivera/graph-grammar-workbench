import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE CATASTROPHE — rarely the place a quest centres on comes APART at the worst moment: an underground
// vault floods or caves in, a timber hall catches fire, a stone keep's wall gives way (worldgen flags the
// target place `disaster` with a kind-appropriate `disasterKind`). The deed is half-done and now the very
// ground is against you — a sudden, specific spike of danger that turns the climax into a scramble and
// forces a real choice under pressure:
//   • flee with what you came for (athletics) — beat the collapse out, prize in hand → rejoin.
//   • press through it (valor) — refuse to be driven off, finish it as the place falls → rejoin, at a cost.
//   • turn back for a trapped soul (DIVERGE) — someone is caught in the wrack; go back knowing it may cost
//     you the prize → its own ending, a life chosen over the goal.
// Matched on the destination carrying the `disaster` flag, so it only ever fires on the rare primed run —
// a specific event that fits exactly what this place is. Rising stage: the disaster strikes as you close
// on the climax, forcing the scramble before the deed is sealed (rising uncapped branches fire reliably
// when their match is present; a falling one diluted against the denouement and was wasted on most runs).
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'ct-the-place-comes-apart',
    title: 'The place comes apart',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    description:
      'At the height of the job the destination itself gives way — flood, fire, or collapse matched to what the place is. Flee with the prize, press through to finish it, or turn back for someone caught in the wrack. Matches a destination primed for disaster.',
    prompt: 'the very place is coming apart around you at the worst possible moment — what do you do?',
    match: { nodes: [{ id: 'place', label: 'Location', where: [{ key: 'disaster', op: 'eq', value: true }] }] },
    about: { to: 'place', label: 'at' },
    options: [
      {
        step: {
          action: 'flee-the-collapse',
          objective: 'grab what you came for and get out ahead of it, before the way out closes for good',
          completion: 'you beat the collapse to the door by a breath — out, and what you came for still in hand',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('athletics'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to come out alive AND with the thing you came for, and not have to choose',
          toward: 'place',
        },
      },
      {
        step: {
          action: 'press-through-it',
          objective: 'refuse to be driven off half-done — finish the work even as the place falls around you',
          completion: 'you hold your nerve in the chaos and see it through; you barely make it out, but it is done',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('valor'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to let nothing — not even the place tearing itself apart — stop you finishing',
          toward: 'place',
          shift: true,
        },
      },
      {
        step: {
          action: 'turn-back-for-another',
          objective:
            'someone is caught in the wrack and crying out — go back for them, though it may cost you the prize and more',
          completion:
            'you turn back into the ruin for a stranger’s life and drag them clear, the prize left to the fire and water',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('valor'), difficulty: lit('hard') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'a life chosen over the prize',
            objective: 'you came out with a saved soul and nothing else — the job lost, but not your soul with it',
          },
        },
        motivation: {
          drive: 'to not walk past a life to save a thing, whatever it costs you',
          toward: 'place',
          shift: true,
        },
      },
    ],
  }),
]
