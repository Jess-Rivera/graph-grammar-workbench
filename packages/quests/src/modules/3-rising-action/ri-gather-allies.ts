import { matchModule, roleProps } from '../kit.ts'

// ENLIST A LOCAL — instead of conjuring a faceless "a willing ally", MATCH a real world NPC who is
// on the party's side (decent affinity), an ordinary capable hand (a commoner, not a quest principal,
// not a victim overwhelmed by a menace at their door) and win them over for the work ahead. Stamped
// role:ally so they become a real, named face in the tale and later beats leave them be. Grounded in
// an actual inhabitant of the world, not a mad-libs stranger. `role absent` keeps it off principals
// and off anyone already a companion, so the two recruit beats never pick the same NPC.
export default matchModule({
  key: 'ri-gather-allies',
  title: 'Enlist a local',
  stage: 'rising',
  weight: 2,
  description:
    'Win a real world NPC who is on the party’s side — an ordinary willing hand — over to help with the work ahead, rather than minting a faceless ally.',
  step: {
    action: 'recruit',
    objective: 'win a willing local over to lend a hand with the work',
    completion: 'a real ally — a known face — joins the effort',
    interaction: 'dialogue',
  },
  match: {
    nodes: [
      {
        id: 'ally',
        label: 'NPC',
        where: [
          { key: 'affinity', op: 'gte', value: 40 }, // on the party's side
          { key: 'role', op: 'absent' }, // not a quest principal, not already a companion
          { key: 'entangled', op: 'absent' }, // not caught up as a rival operative this quest
          { key: 'station', op: 'eq', value: 'commoner' }, // an ordinary hand, not a quest-giving head
          { key: 'safety', op: 'gte', value: 45 }, // not a victim the menace at their door has overwhelmed
        ],
        set: roleProps('ally'),
      },
    ],
  },
  links: [{ to: 'ally', label: 'involves' }],
  motivation: { drive: 'to have a willing hand for the work ahead', toward: 'ally' },
})
