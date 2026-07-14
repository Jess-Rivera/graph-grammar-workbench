import { lit } from 'graph-grammar'
import { matchModule, roleProps, hasRole, type BeatDescriptor } from '../kit.ts'

// COMPANIONS — a temporary party member, as a gameplay system rather than a one-off "an ally joins"
// line. A real world NPC who trusts the party (high affinity) and is on your side (not an
// `adversary`) can JOIN for the journey, LEND their aid on the road, and then either be PERSUADED to
// see the quest through, or take their LEAVE before the end. The state lives on the NPC as graph
// props, so the beats interlock into a real arc:
//
//   recruit (role→companion) → aid (aided) → [persuade (committed)] → depart (falling, only if NOT committed)
//
// The player's lever is the persuade: convince the companion to commit and they stay to the end
// (no departure fires); leave it, and their own road parts from yours before the quest is done.
// Scoped to the journey archetypes, where having a hand on the road actually means something.
export const modules: BeatDescriptor[] = [
  // RECRUIT — a trusted, willing world NPC (high affinity, on your side) joins the party. Stamped
  // role:companion so the other companion beats can track them and the generic beats leave them be.
  matchModule({
    key: 'cp-recruit',
    title: 'A companion joins',
    stage: 'rising',
    weight: 4,
    uncapped: true,
    description:
      'A real world NPC who trusts the party (high affinity) and is on your side joins the party for the journey ahead — a temporary companion, tracked by role:companion.',
    step: {
      action: 'recruit',
      objective: 'bring a trusted, willing hand into the party for the road ahead',
      completion: 'they take up with the party — a companion for the journey',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        {
          id: 'comp',
          label: 'NPC',
          where: [
            // a willing friend (high affinity), not already a rival operative this quest entangled,
            // and not a quest principal. Faction is NOT a bar — an individual who trusts the party
            // can travel with them across faction lines (and once stamped role:companion they can no
            // longer be picked up as a rival operative, so the two roles never collide).
            { key: 'affinity', op: 'gte', value: 50 },
            { key: 'role', op: 'absent' },
            { key: 'entangled', op: 'absent' },
            // a capable ordinary hand — not a faction head (patrons commission quests, they don't
            // tag along), and not themselves a victim the menace at their door has overwhelmed
            // (those are the folk-in-peril the quest HELPS — the `safety` floor excludes them).
            { key: 'station', op: 'eq', value: 'commoner' },
            { key: 'safety', op: 'gte', value: 50 },
          ],
          set: roleProps('companion'),
        },
      ],
    },
    links: [{ to: 'comp', label: 'involves' }],
    motivation: { drive: 'to have a trusted hand at your side for the hard road ahead', toward: 'comp' },
  }),
  // AID — on the road, the companion lends their skill where a leg turns hard (fires once they have
  // joined; marks them `aided` so they have proven their worth before any later parting).
  matchModule({
    key: 'cp-aid',
    title: 'The companion lends a hand',
    stage: 'rising',
    weight: 5,
    uncapped: true,
    description:
      'While a companion travels with the party, they lend their skill where the road turns hard — the help a temporary party member gives along the journey.',
    step: {
      action: 'aid',
      objective: 'let the companion lend their skill where this leg of the road turns hard',
      completion: 'the leg is won the easier for having them along',
      interaction: 'skillcheck',
      check: { skill: 'survival', difficulty: 'moderate' },
    },
    match: {
      nodes: [
        {
          id: 'comp',
          label: 'NPC',
          where: [hasRole('companion'), { key: 'aided', op: 'absent' }, { key: 'departed', op: 'absent' }],
          set: { aided: lit(true) },
        },
      ],
    },
    links: [{ to: 'comp', label: 'involves' }],
  }),
  // PERSUADE — the player's lever: negotiate the companion to commit to the WHOLE quest, not just
  // this leg. Sets `committed`, which is what stops the later departure from firing.
  matchModule({
    key: 'cp-persuade',
    title: 'Persuade the companion to stay',
    stage: 'rising',
    weight: 3,
    uncapped: true,
    description:
      'Negotiate the companion into seeing the quest through to its end rather than only the leg they signed on for. On success they are committed and will not leave partway.',
    step: {
      action: 'persuade',
      objective: 'persuade the companion to see the whole quest through, not just the leg they signed on for',
      completion: 'they give their word to stay to the end',
      interaction: 'skillcheck',
      check: { skill: 'persuasion', difficulty: 'moderate' },
    },
    match: {
      nodes: [
        {
          id: 'comp',
          label: 'NPC',
          where: [hasRole('companion'), { key: 'committed', op: 'absent' }, { key: 'departed', op: 'absent' }],
          set: { committed: lit(true) },
        },
      ],
    },
    links: [{ to: 'comp', label: 'involves' }],
    motivation: { drive: 'to keep a capable ally at your side for what is still to come', toward: 'comp' },
  }),
  // DEPART — the companion's own road parts from yours before the end. Fires (in the falling stage,
  // mid-to-late) ONLY when they were NOT persuaded to commit — so a player who skipped the persuade
  // loses their help partway through, the way a fixed-term companion leaves when their term is up.
  matchModule({
    key: 'cp-depart',
    title: 'The companion takes their leave',
    stage: 'falling',
    weight: 4,
    uncapped: true,
    description:
      'An un-committed companion’s road parts from the party’s before the quest is done — they take their leave, and their help is gone for the rest. Cannot fire if they were persuaded to stay.',
    step: {
      action: 'part-ways',
      objective: 'part ways with the companion as their own road turns away from yours',
      completion: 'they take their leave; the rest of the road is the party’s alone',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        {
          id: 'comp',
          label: 'NPC',
          where: [
            hasRole('companion'),
            { key: 'committed', op: 'absent' },
            { key: 'departed', op: 'absent' },
            // a planted agent never merely "wanders off" — their exit is the betrayal (tc-the-turn).
            { key: 'secretAgent', op: 'absent' },
          ],
          set: { departed: lit(true) },
        },
      ],
    },
    links: [{ to: 'comp', label: 'involves' }],
  }),
]
