import { goalModule } from '../kit.ts'

// investigate, COMBAT KIND (a beast/blight, not a culprit) — the investigation runs the wrong to its
// SOURCE and the answer has teeth. The climax is a confrontation, not an accusation: corner the thing
// in its lair and put it down. Matches the high-threat wilds Foe worldgen bound as `role:source`; it
// claims the climax slot only for a combat-kind investigation (where `cl-expose-culprit` is NAC-gated
// off), so a person whodunit still exposes a culprit and a beast hunt ends in a kill.
export default goalModule({
  key: 'cl-confront-source',
  title: 'Confront the source',
  requires: ['Investigation', 'Combat'],
  description: 'Corner the beast behind the killings in its lair and put it down.',
  step: {
    action: 'confront-source',
    objective: 'corner the source of the killings in its lair and put it down',
    completion: 'the thing behind the wrong is run to ground and destroyed; the killing stops at its root',
    interaction: 'combat',
  },
  target: { label: 'Foe', role: 'source' },
})
