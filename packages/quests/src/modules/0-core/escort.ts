import { core } from './core.ts'

export default core({
  key: 'escort',
  title: 'Escort',
  pattern: 'escort',
  target: { label: 'NPC', role: 'charge' },
  description: 'Escort archetype: a person or thing must be guarded across a dangerous journey.',
  // Lean by design: an escort is ONE throughline — keep the charge alive down the road — and reads
  // as incoherent when it piles up unrelated faction-politics and roadside detours. A low ceiling
  // keeps only a setback or two, and those are scoped (see registry EXCLUDE[escort]) to real threats
  // to the charge (a foe, a peril, a sealed way), not the wider world's business.
  control: { minComplications: 1, maxComplications: 2 },
})
