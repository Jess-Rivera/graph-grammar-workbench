import { pn } from 'graph-grammar'
import { goalModule, type BeatDescriptor } from '../kit.ts'

// escort (NPC role:charge) — the charge must be got THROUGH the final danger to the
// journey's end. Two mutually-exclusive variants share the (sole-consumer) climax slot so
// the escort always has a real place to shepherd the charge TO:
//   • shepherd-through — the ordinary escort with a road: match the destination
//     (role:route-end) and MOVE the charge there, so the climax reads "get «the charge»
//     through to «the destination»" and plays as the final leg of the journey.
//   • shepherd-in — the rare on-the-spot escort (no route was laid: destination == home):
//     NAC'd on route-end, it grounds the last stand at home (role:home, always present).
export const modules: BeatDescriptor[] = [
  goalModule({
    key: 'cl-shepherd-charge',
    title: 'Shepherd the charge through',
    requires: ['Escort'],
    description: 'Get the charge through the final danger and safely to the journey’s end.',
    step: {
      action: 'shepherd',
      objective: 'get the charge safely through the final danger to the journey’s end',
      completion: 'the charge survives the worst of it and reaches the destination',
      interaction: 'escort',
    },
    target: { label: 'NPC', role: 'charge' },
    involve: { label: 'Location', role: 'route-end' },
    movesTo: 'involve',
  }),
  goalModule({
    key: 'cl-shepherd-charge-in',
    title: 'Shepherd the charge through (on the spot)',
    requires: ['Escort'],
    description:
      'No road was laid (the charge is delivered where you stand): hold the charge through the final danger at home.',
    step: {
      action: 'shepherd',
      objective: 'get the charge safely through the final danger, here where they must be delivered',
      completion: 'the charge survives the worst of it',
      interaction: 'escort',
    },
    target: { label: 'NPC', role: 'charge' },
    involve: { label: 'Location', role: 'home' },
    movesTo: 'involve',
    // Only when NO destination road exists (route-end absent) — otherwise shepherd-through owns the slot.
    nac: [
      { nodes: [pn('re', 'Location', { predicates: [{ key: 'role:route-end', op: 'eq', value: true }] })], edges: [] },
    ],
  }),
]
