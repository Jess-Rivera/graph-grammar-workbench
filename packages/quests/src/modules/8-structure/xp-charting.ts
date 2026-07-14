import { lit, incProp } from 'graph-grammar'
import { matchModule, type BeatDescriptor } from '../kit.ts'

// EXPLORE — charting an unknown place is not a single "reach it" beat: the place is VAST, and the
// party must work across it, mapping reach after reach until they have covered enough of it to find
// what they came for. A `sites` counter on the discovery is the coverage target; a repeatable beat
// charts another reach and decrements it, and a "mapped enough" beat fires only once the place is
// substantially covered (sites ≤ 0). Then the climax (cl-chart-unknown) recovers the secret. This
// turns explore from travel + one line into a real survey with multiple pieces. Scoped to explore.
export const modules: BeatDescriptor[] = [
  // SURVEY — take the measure of the unknown place: it is vast, several reaches to chart.
  matchModule({
    key: 'xp-survey',
    title: 'Survey the unknown place',
    stage: 'rising',
    requires: ['Travel'],
    weight: 5,
    uncapped: true,
    description:
      'Reach the threshold of the unknown place and take its measure — it is vast, several distinct reaches to chart before what lies within can be found. Seeds the coverage the charting then works down.',
    step: {
      action: 'survey',
      objective: 'take the measure of the unknown place — it is vast, and must be charted reach by reach',
      completion: 'the scale of it is plain: several reaches to map before its secret can be found',
      interaction: 'travel',
    },
    match: {
      nodes: [
        {
          id: 'disc',
          label: 'Location',
          where: [
            { key: 'role:discovery', op: 'eq', value: true },
            { key: 'sites', op: 'absent' },
          ],
          set: { sites: lit(3) },
        },
      ],
    },
    links: [{ to: 'disc', label: 'moves_to' }],
  }),
  // CHART A REACH — map another reach of the place (repeatable; decrements coverage until covered).
  matchModule({
    key: 'xp-chart-site',
    title: 'Chart another reach',
    stage: 'rising',
    requires: ['Travel'],
    weight: 6,
    uncapped: true,
    repeatable: true,
    description:
      'Push into and map another distinct reach of the unknown place — a hall, a vault, a buried level. Repeatable; each reach charted brings the coverage closer to enough to find what lies within.',
    step: {
      action: 'chart',
      objective: 'push into and chart another reach of the unknown place',
      completion: 'another reach is mapped; the unknown shrinks',
      interaction: 'travel',
    },
    match: {
      nodes: [
        {
          id: 'disc',
          label: 'Location',
          where: [
            { key: 'role:discovery', op: 'eq', value: true },
            { key: 'sites', op: 'gte', value: 1 },
          ],
          set: { sites: incProp('disc', 'sites', -1) },
        },
      ],
    },
    // Pushing INTO the place to map it — ground the travel there (moves_to), so each reach charted
    // is a real leg into «the discovery», not a locationless auto-advance.
    links: [{ to: 'disc', label: 'moves_to' }],
  }),
  // MAPPED ENOUGH — only once the place is substantially covered (sites ≤ 0): now to find the secret.
  matchModule({
    key: 'xp-mapped',
    title: 'Mapped enough to find it',
    stage: 'rising',
    requires: ['Travel'],
    weight: 5,
    uncapped: true,
    description:
      'With the place charted reach by reach, enough of it is mapped to work out where what they came for must lie. Fires only once coverage is substantial (every surveyed reach charted).',
    step: {
      action: 'piece-together',
      objective: 'piece the charted reaches together and work out where what you came for must lie',
      completion: 'the map is whole enough — the place’s secret can now be run to ground',
      interaction: 'skillcheck',
      check: { skill: 'lore', difficulty: 'moderate' },
    },
    match: {
      nodes: [
        {
          id: 'disc',
          label: 'Location',
          where: [
            { key: 'role:discovery', op: 'eq', value: true },
            { key: 'sites', op: 'lte', value: 0 },
          ],
        },
      ],
    },
    links: [{ to: 'disc', label: 'targets' }],
  }),
]
