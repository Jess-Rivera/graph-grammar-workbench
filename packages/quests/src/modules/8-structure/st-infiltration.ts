import { lit } from 'graph-grammar'
import { gatedBranchModule } from '../kit.ts'

// Gated branch with FAILURE: how to get inside, with options whose
// availability depends on earlier facts and game capabilities. With leverage
// (from st-leverage) you can bluff in safely; WITHOUT it, going in blind risks
// an early failure. The stealth fallback is always available so the branch is
// never a dead end. A SET of registry entries (base + one per option) — spread by index.
export default gatedBranchModule({
  key: 'st-infiltration',
  title: 'Infiltration approach',
  stage: 'rising',
  description:
    'Choose how to get inside; the available approaches depend on what the party holds and what the game supports.',
  prompt: 'how to get inside',
  obstacle: {
    label: 'Prerequisite',
    props: { kind: lit('defenses'), name: lit('the entrance defenses') },
    edge: 'requires',
  },
  fallback: {
    title: 'Find an unguarded way in',
    step: {
      action: 'sneak-in',
      objective: 'find and use an unguarded way in',
      completion: 'the party is inside, unnoticed',
      interaction: 'stealth',
    },
  },
  options: [
    {
      key: 'leverage',
      title: 'Walk in on your leverage',
      requires: ['Speech'],
      require: { label: 'Item', role: 'leverage' },
      step: {
        action: 'bluff',
        objective: 'walk in openly using the leverage you hold',
        completion: 'the party is waved through',
        interaction: 'dialogue',
      },
    },
    {
      key: 'force',
      title: 'Storm the entrance',
      requires: ['Combat'],
      step: {
        action: 'storm',
        objective: 'storm the entrance head-on',
        completion: 'the party is in, loudly',
        interaction: 'combat',
      },
      aux: {
        label: 'Foe',
        props: { role: lit('door-guard'), 'role:door-guard': lit(true), name: lit('the door guards') },
        edge: 'involves',
      },
    },
    {
      key: 'botch',
      title: 'Slip in cold (risky)',
      weight: 3,
      forbid: { label: 'Item', role: 'leverage' },
      step: {
        action: 'slip',
        objective: 'try to slip in cold, with nothing to lean on',
        completion: 'the attempt is made',
        interaction: 'stealth',
      },
      fail: { mode: 'caught', reason: 'tripped the alarm going in blind' },
    },
  ],
})
