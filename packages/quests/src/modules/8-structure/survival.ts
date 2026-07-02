import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// SURVIVAL ORDEAL — give `survive` a real shape instead of a flat "endure, then reach safety". The
// deadly home region carries a named PERIL (a storm / killing cold / flood — seeded by worldgen);
// these beats build the ordeal around it, with player expression and a real low point:
//   • WEATHER IT (rising) — how you face the peril: push through it, hole up and wait, or read the
//     land for a way through (different checks; all rejoin — approaches to the SAME ordeal).
//   • THE STORES RUN THIN (rising) — a SECOND, compounding hardship: provisions run low, so ration
//     hard, push on fast, or forage the killing land. Makes the crossing a MOUNTING ordeal, not one
//     storm — so survival is the spine of the quest, not a single beat lost amid travel.
//   • THE BREAKING POINT (falling) — the ordeal's nadir, where it nearly finishes you: dig deep and
//     reach safety whole, cut everything loose to live, or gamble a desperate shortcut. Forking ends.
//     Now UNCAPPED, so the ordeal reliably builds to this peak instead of skipping to safety.
//   • THE WILD HAS TEETH (rising) — the killing season has driven a starving predator out to hunt the
//     party; active danger amid the endurance: stand and fight, drive it off, or flee and let it have
//     the dead weight (a grim ending — you escape the beast but the cold will finish the job).
// Matched on the home region (role:home) and its peril, so they ground in the specific deadly country.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'sv-weather-it',
    title: 'Weather the ordeal',
    stage: 'rising',
    uncapped: true,
    weight: 7,
    requires: ['Survival'],
    description:
      'The region’s peril closes in mid-crossing. How you face it is the heart of survival: push through the teeth of it, hole up and wait it out, or read the land for a way around. Matches the deadly home region and its named peril.',
    prompt: 'the deadly country turns on you — how do you weather it?',
    match: {
      nodes: [
        {
          id: 'land',
          label: 'Location',
          where: [
            { key: 'role:home', op: 'eq', value: true },
            { key: 'peril', op: 'exists' },
          ],
        },
      ],
    },
    about: { to: 'land', label: 'at' },
    options: [
      {
        step: {
          action: 'push-through',
          objective: 'set your teeth and push straight through the worst of it, fast, before it wears you down',
          completion: 'you punch through the teeth of the peril — quicker, and harder on the body',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('constitution'), difficulty: lit('hard') }, edge: 'check' },
        motivation: { drive: 'to be through the worst of it before it can break you', toward: 'land' },
      },
      {
        step: {
          action: 'hole-up',
          objective: 'hole up and wait for the peril to break before moving on — slower, but it spares the party',
          completion: 'you wait out the worst under cover; time lost, strength kept',
          interaction: 'decision',
        },
        motivation: { drive: 'to outlast the land rather than out-muscle it', toward: 'land' },
      },
      {
        step: {
          action: 'read-the-land',
          objective: 'read the country for the one way through the peril does not hold',
          completion: 'the land yields a path it kept hidden; you slip the worst of the danger',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('moderate') }, edge: 'check' },
        motivation: { drive: 'to make the deadly country itself show you the way out', toward: 'land' },
      },
    ],
  }),

  branchMatchModule({
    key: 'sv-dwindling-supplies',
    title: 'The stores run thin',
    stage: 'rising',
    uncapped: true,
    weight: 6,
    requires: ['Survival'],
    description:
      'The ordeal grinds on and the provisions — food, water, dry wood, lamp-oil — run low against the long cold. Tighten the belts and ration what is left, spend your strength to clear the country before the stores are gone, or forage the killing land itself. A second, compounding hardship that makes the crossing a mounting ordeal, not one storm. Matches the deadly home region.',
    prompt: 'the stores are running out with the far side not yet in sight — how do you stretch them?',
    match: {
      nodes: [
        {
          id: 'land',
          label: 'Location',
          where: [
            { key: 'role:home', op: 'eq', value: true },
            { key: 'peril', op: 'exists' },
          ],
        },
      ],
    },
    about: { to: 'land', label: 'at' },
    options: [
      {
        step: {
          action: 'ration-hard',
          objective: 'tighten the belts and ration what little is left — go hungry and cold to make it last',
          completion: 'you eke the stores out, but the party crosses the rest weakened, running on empty',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('constitution'), difficulty: lit('moderate') }, edge: 'check' },
        motivation: {
          drive: 'to make what you have last the whole crossing, whatever it costs the body',
          toward: 'land',
        },
      },
      {
        step: {
          action: 'press-on-fast',
          objective:
            'spend your strength now while you still have it — drive hard to clear the country before the stores fail',
          completion: 'you burn through the provisions in a hard push, betting on reaching safety before they run dry',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('valor'), difficulty: lit('hard') }, edge: 'check' },
        motivation: { drive: 'to outrun the running-out rather than starve by inches', toward: 'land' },
      },
      {
        step: {
          action: 'forage-the-waste',
          objective:
            'turn to the killing country itself for food and fuel — hunt, dig, and scavenge what it grudges up',
          completion: 'the land yields just enough to go on, at the cost of the time and risk the foraging took',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('hard') }, edge: 'check' },
        motivation: { drive: 'to wring sustenance from the very country trying to kill you', toward: 'land' },
      },
    ],
  }),

  branchMatchModule({
    key: 'sv-breaking-point',
    title: 'The breaking point',
    stage: 'falling',
    // UNCAPPED — the nadir is the dramatic peak of a survival quest; an ordeal should reliably build to a
    // breaking point (dig-deep / cut-loose / gamble), not skip straight to safety. Two options DIVERGE,
    // so most survives end with a real, varied payoff rather than a flat "and then you arrived".
    uncapped: true,
    weight: 7,
    requires: ['Survival'],
    description:
      'The ordeal’s lowest point, where the deadly country nearly finishes the party. Dig deep and reach safety whole, cut everything loose to live, or gamble a desperate shortcut through worse ground. Matches the deadly home region.',
    prompt: 'the ordeal has all but finished you — what gets you the last of the way?',
    match: {
      nodes: [{ id: 'land', label: 'Location', where: [{ key: 'role:home', op: 'eq', value: true }] }],
    },
    about: { to: 'land', label: 'at' },
    options: [
      {
        step: {
          action: 'dig-deep',
          objective: 'find the last of your strength and drive on through to safety on willpower alone',
          completion: 'you come through whole, by nothing but the refusal to lie down',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('valor'), difficulty: lit('hard') }, edge: 'check' },
        motivation: { drive: 'to refuse the country the last word', toward: 'land' },
      },
      {
        step: {
          action: 'cut-loose',
          objective:
            'cut loose everything that slows you — gear, cargo, all of it — and live with nothing but your lives',
          completion: 'you reach safety with empty hands and your breath, and that is enough',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'came through with nothing but your lives',
            objective: 'you live, but everything you carried is out there in the deadly country still',
          },
        },
        motivation: {
          drive: 'to trade everything you carry for the breath in your lungs',
          toward: 'land',
          shift: true,
        },
      },
      {
        step: {
          action: 'gamble-shortcut',
          objective: 'chance a desperate shortcut through even worse ground to cut the ordeal short',
          completion: 'the gamble all but kills you — but the far edge of the country is suddenly close',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('luck'), difficulty: lit('hard') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'gambled the shortcut and barely crawled out',
            objective: 'you crawl out of the killing country alive against the odds, and will not soon forget it',
          },
        },
        motivation: { drive: 'to bet everything on a shorter road out of the dying land', toward: 'land', shift: true },
      },
    ],
  }),

  branchMatchModule({
    key: 'sv-the-wild-has-teeth',
    title: 'The wild has teeth',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    requires: ['Survival'],
    description:
      'The killing season has not only weather in it: a starving predator, driven from its range by the same cold, has caught the party’s scent and stalks them through the white. Stand and fight it, drive it off with fire and noise, or cut loose the dead weight it wants and run. Matches a real wilds foe the worldgen marked a stalker.',
    prompt: 'something has been pacing you through the storm for miles — and now it closes; how do you meet it?',
    match: {
      nodes: [{ id: 'beast', label: 'Foe', where: [{ key: 'stalker', op: 'eq', value: true }] }],
    },
    about: { to: 'beast', label: 'involves' },
    options: [
      {
        step: {
          action: 'stand-and-fight',
          objective: 'turn and meet the starving thing head-on — put it down before it picks the party apart',
          completion: 'the predator is killed in the snow; the trail is the party’s own again',
          interaction: 'combat',
        },
        motivation: { drive: 'to end the threat at your back rather than be run down exhausted', toward: 'beast' },
      },
      {
        step: {
          action: 'drive-it-off',
          objective:
            'hold it off with fire, noise, and high ground until the beast thinks the party not worth the cost',
          completion: 'the thing slinks back into the white, denied — for now',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('moderate') }, edge: 'check' },
        motivation: { drive: 'to spend no strength you cannot spare on a fight you can avoid', toward: 'beast' },
      },
      {
        step: {
          action: 'cut-loose-and-run',
          objective: 'throw it the packs and the kill it can smell, and run while it falls on the dead weight',
          completion: 'the beast takes the bait and the party flees — alive, but stripped of everything they carried',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'outran the beast, but not the cold',
            objective:
              'you bought your lives with everything you carried — clear of the predator, but the killing country still has its due to take',
          },
        },
        motivation: {
          drive: 'to put distance between the party and those teeth at any price',
          toward: 'beast',
          shift: true,
        },
      },
    ],
  }),
]
