import { lit } from 'graph-grammar'
import { branchMatchModule, complicationTally } from '../kit.ts'

// GROUNDED BRANCH COMPLICATION — a RIVAL FACTION'S OPERATIVE, pressing their own bloc's aims, gets
// in the way, and a CHOICE of how to deal with them. The old version matched ANY un-roled NPC with
// a desire, so it cast bystanders as antagonists — a menaced commoner, or even someone of the
// patron's OWN faction — "whose designs cross the quest", with no reason to oppose you.
//
// Now it matches only an `adversary`: a figure worldgen flags as belonging to a DIFFERENT faction
// than the patron and who is NOT themselves a victim (no menace at their door). So the obstacle is
// always someone whose faction's aims plausibly cut across the job — never the patron's own people,
// never a menaced bystander. Their faction (`bloc`) names the bent behind the interference (the
// WHY); the concrete action is to confront them, buy them off, or slip their scheme. Each once.
export default branchMatchModule({
  key: 'ri-rival-agenda',
  title: 'A rival faction’s operative in the way',
  stage: 'rising',
  weight: 7,
  uncapped: true,
  // ONCE per quest — a second identical "rival operative" choice block reads as repetition; the
  // floor fills with varied complication types instead.
  repeatable: false,
  description:
    'A figure of another faction, pressing their own bloc’s aims, has taken an interest in the same ground and cuts across the job. The party CHOOSES how to handle them: confront, buy off, or outmaneuver. Names who, their faction, and (via their desire) why; only ever a real outsider, never the patron’s own folk or a victim. Each operative entangled at most once.',
  prompt: 'how to handle a rival faction’s operative whose own bloc’s aims cut across the job',
  match: {
    nodes: [
      {
        id: 'figure',
        label: 'NPC',
        where: [
          { key: 'adversary', op: 'eq', value: true },
          { key: 'role', op: 'absent' },
          { key: 'entangled', op: 'absent' },
        ],
        set: { entangled: lit(true) },
      },
      // the faction the figure acts for — names the bent behind their interference.
      { id: 'bloc', label: 'Faction', where: [] },
      complicationTally('ceiling'),
    ],
    edges: [{ from: 'figure', to: 'bloc', label: 'member_of' }],
    nac: [],
  },
  about: { to: 'figure', label: 'involves' },
  options: [
    {
      step: {
        action: 'confront',
        objective: 'confront the enemy and break their interference outright',
        completion: 'their move against the job is faced down',
        interaction: 'decision',
      },
      motivation: { drive: 'to settle this here rather than let their grudge dog the whole job', toward: 'figure' },
    },
    {
      step: {
        action: 'buy-off',
        objective: 'cut a separate deal so the enemy stands aside and lets the work go on',
        completion: 'a price is found and they withdraw — for now',
        interaction: 'dialogue',
      },
      aux: { label: 'SkillCheck', props: { skill: lit('persuasion'), difficulty: lit('moderate') }, edge: 'check' },
      motivation: { drive: 'to turn an enemy’s greed against their grudge and buy a clear path', toward: 'figure' },
    },
    {
      step: {
        action: 'outmaneuver',
        objective: 'slip the enemy’s scheme before it can bite, leaving them grasping at air',
        completion: 'their interference comes to nothing, none the wiser',
        interaction: 'stealth',
      },
      motivation: { drive: 'to deny them the satisfaction and the job the delay', toward: 'figure' },
    },
  ],
})
