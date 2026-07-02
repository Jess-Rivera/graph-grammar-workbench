import { lit } from 'graph-grammar'
import { gatedBranchModule, type BeatDescriptor } from '../kit.ts'

// STRUCTURE layer — GATED-BRANCH + FAILURE modules: abstract, composable
// "how do you get past this obstacle?" forks mined from recurring RPG-plot
// shapes (infiltration, prison break, hijacking, diplomacy, surveillance,
// hazard crossing, chase, approach). Each is GENERIC structure, not a plot
// replica.
//
// Every gatedBranchModule here obeys the invariants:
//  • a `fallback` option that requires nothing (the branch is never a dead end),
//  • at least one option with `fail:{mode,reason}` (a path that can fail early,
//    path-dependently — it forks to a Fail terminal),
//  • at least one option GATED by a capability `requires`, a `require` fact, or
//    a `forbid` NAC.
// Materialised actors named in prose are real aux entities (a guard → a Foe, an
// official → an NPC). SkillChecks carry difficulty:lit(...) — never a number.
export const BRANCH_MODULES: BeatDescriptor[] = [
  // INFILTRATION (Breaking & Entering / Hidden Base): how to get inside.
  // Stealth fallback always works; bribe needs leverage; force needs Combat;
  // slipping in blind can get you caught.
  ...gatedBranchModule({
    key: 'sb-infiltrate',
    title: 'Get inside',
    stage: 'rising',
    description:
      'Decide how to breach a guarded perimeter; which approaches are open depends on what the party holds and what the game supports.',
    prompt: 'how to get past the perimeter',
    obstacle: {
      label: 'Prerequisite',
      props: { kind: lit('perimeter'), name: lit('the perimeter defenses') },
      edge: 'requires',
    },
    fallback: {
      title: 'Slip through a gap in the patrols',
      step: {
        action: 'sneak-in',
        objective: 'find and exploit a gap in the patrols',
        completion: 'the party is inside, unseen',
        interaction: 'stealth',
      },
    },
    options: [
      {
        key: 'bribe',
        title: 'Buy your way past the gate',
        requires: ['Speech'],
        require: { label: 'Item', role: 'leverage' },
        step: {
          action: 'bribe',
          objective: 'lean on what you hold to be waved through the gate',
          completion: 'a guard looks the other way and the party walks in',
          interaction: 'dialogue',
        },
        aux: {
          label: 'Foe',
          props: { role: lit('gate-guard'), 'role:gate-guard': lit(true), name: lit('the gate guard') },
          edge: 'involves',
        },
      },
      {
        key: 'force',
        title: 'Force the entrance',
        requires: ['Combat'],
        step: {
          action: 'breach',
          objective: 'fight through the entrance head-on',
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
        key: 'blind',
        title: 'Slip in blind (risky)',
        weight: 1,
        forbid: { label: 'Item', role: 'leverage' },
        step: {
          action: 'slip',
          objective: 'try to slip in with no read on the patrols',
          completion: 'the attempt is made',
          interaction: 'stealth',
        },
        fail: { mode: 'caught', reason: 'walked straight into a patrol with no cover story' },
      },
    ],
  }),

  // PRISON BREAK (Stalag 23): how to break out.
  // Bluff the guards (Speech), tunnel out (skillcheck fallback), start a riot
  // (Combat), or just rush it (fail: recaptured).
  ...gatedBranchModule({
    key: 'sb-prison-break',
    title: 'Break out',
    stage: 'inciting',
    description:
      'The party is confined and must engineer an escape; the means depend on their skills and what the game supports.',
    prompt: 'how to break out of confinement',
    obstacle: { label: 'Location', props: { kind: lit('holding'), name: lit('the holding cells') }, edge: 'moves_to' },
    fallback: {
      title: 'Dig a tunnel out',
      step: {
        action: 'tunnel',
        objective: 'dig and shore up a hidden tunnel past the walls',
        completion: 'the tunnel breaks through beyond the perimeter',
        interaction: 'skillcheck',
      },
      aux: {
        label: 'SkillCheck',
        props: { kind: lit('Survival'), difficulty: lit('moderate'), name: lit('the long dig') },
        edge: 'check',
      },
    },
    options: [
      {
        key: 'con',
        title: 'Con the guards into opening the door',
        requires: ['Speech'],
        step: {
          action: 'con',
          objective: 'talk the guards into opening the door',
          completion: 'the door swings open on a lie',
          interaction: 'dialogue',
        },
        aux: {
          label: 'Foe',
          props: { role: lit('jailer'), 'role:jailer': lit(true), name: lit('the cellblock jailer') },
          edge: 'involves',
        },
      },
      {
        key: 'riot',
        title: 'Start a riot for cover',
        requires: ['Combat'],
        step: {
          action: 'riot',
          objective: 'incite a riot and break out in the chaos',
          completion: 'the party slips out under cover of the uproar',
          interaction: 'combat',
        },
        aux: {
          label: 'Foe',
          props: { role: lit('guards'), 'role:guards': lit(true), name: lit('the prison guards') },
          edge: 'involves',
        },
      },
      {
        key: 'rush',
        title: 'Just rush the gate (risky)',
        weight: 1,
        step: {
          action: 'rush',
          objective: 'make a desperate dash for the gate',
          completion: 'the dash is made',
          interaction: 'travel',
        },
        fail: { mode: 'recaptured', reason: 'ran headlong into the guard detail and was dragged back' },
      },
    ],
  }),

  // HIJACKED CONVEYANCE (Take Us to Memphis): retake the vehicle/vessel.
  // Talk them down (Speech) needs leverage over them; sabotage it quietly
  // (Stealth) fallback; storm it (Combat); or panic and force it (fail:
  // hostages hurt).
  ...gatedBranchModule({
    key: 'sb-retake',
    title: 'Retake the conveyance',
    stage: 'rising',
    description:
      'A vehicle or vessel has been seized; the party must wrest back control. The viable approaches depend on leverage and capabilities.',
    prompt: 'how to retake the seized conveyance',
    obstacle: {
      label: 'Foe',
      props: { role: lit('hijacker'), 'role:hijacker': lit(true), name: lit('the hijackers') },
      edge: 'targets',
    },
    fallback: {
      title: 'Sabotage the controls and stall them',
      step: {
        action: 'sabotage',
        objective: 'quietly disable the controls so they cannot get away',
        completion: 'the conveyance is dead in the water and the hijackers are stranded',
        interaction: 'stealth',
      },
    },
    options: [
      {
        key: 'talk',
        title: 'Talk the hijackers down',
        requires: ['Speech'],
        require: { label: 'Item', role: 'leverage' },
        step: {
          action: 'negotiate',
          objective: 'use what you hold to talk the hijackers into standing down',
          completion: 'the hijackers surrender without a shot',
          interaction: 'dialogue',
        },
      },
      {
        key: 'storm',
        title: 'Storm the conveyance',
        requires: ['Combat'],
        step: {
          action: 'storm',
          objective: 'breach and overwhelm the hijackers by force',
          completion: 'the hijackers are put down and control is retaken',
          interaction: 'combat',
        },
      },
      {
        key: 'panic',
        title: 'Force it and hope (risky)',
        weight: 1,
        forbid: { label: 'Item', role: 'leverage' },
        step: {
          action: 'force',
          objective: 'rush the hijackers with no plan and no leverage',
          completion: 'the rush is attempted',
          interaction: 'combat',
        },
        fail: { mode: 'hostages-hurt', reason: 'the panicked rush got the hostages hurt' },
      },
    ],
  }),

  // DIPLOMACY (Long or Short Fork): win over a hostile court/host.
  // Observe protocol (needs knowledge of their customs), offer a gift (needs a
  // gift item), flatter your way (Speech) fallback, or blunder in (fail:
  // offended the hosts).
  ...gatedBranchModule({
    key: 'sb-court',
    title: 'Win the room',
    stage: 'exposition',
    description:
      'The party must win over a wary host or court; which openings work depends on what they know and carry.',
    prompt: 'how to win over the host',
    obstacle: {
      label: 'Prerequisite',
      props: { kind: lit('decorum'), name: lit('the host’s expectations') },
      edge: 'requires',
    },
    fallback: {
      title: 'Flatter your way in',
      step: {
        action: 'flatter',
        objective: 'charm and flatter the host into goodwill',
        completion: 'the host warms to the party',
        interaction: 'dialogue',
      },
      aux: {
        label: 'NPC',
        props: { role: lit('host'), 'role:host': lit(true), name: lit('the host') },
        edge: 'involves',
      },
    },
    options: [
      {
        key: 'protocol',
        title: 'Observe the proper protocol',
        requires: ['Investigation'],
        require: { label: 'Item', role: 'lore' },
        step: {
          action: 'observe-protocol',
          objective: 'follow the host’s customs to the letter',
          completion: 'the host is impressed by the party’s respect',
          interaction: 'dialogue',
        },
        aux: {
          label: 'NPC',
          props: { role: lit('host'), 'role:host': lit(true), name: lit('the host') },
          edge: 'involves',
        },
      },
      {
        key: 'gift',
        title: 'Present a fitting gift',
        requires: ['Speech'],
        require: { label: 'Item', role: 'gift' },
        step: {
          action: 'offer-gift',
          objective: 'present a well-chosen gift to the host',
          completion: 'the gift is accepted and the mood shifts',
          interaction: 'dialogue',
        },
      },
      {
        key: 'blunder',
        title: 'Wing it (risky)',
        weight: 1,
        forbid: { label: 'Item', role: 'lore' },
        step: {
          action: 'improvise',
          objective: 'wing the audience with no grasp of their customs',
          completion: 'the attempt is made',
          interaction: 'dialogue',
        },
        fail: { mode: 'offended-the-hosts', reason: 'a clumsy breach of custom insulted the hosts' },
      },
    ],
  }),

  // SURVEILLANCE CONSTRAINT (Look, Don't Touch): hold cover, or break it to
  // intervene. Holding cover (the always-available fallback) is the safe play;
  // creating a quiet distraction (Stealth) is gated; breaking cover outright to
  // help (fail: cover blown) is the risky path.
  ...gatedBranchModule({
    key: 'sb-cover',
    title: 'Hold cover or break it',
    stage: 'rising',
    description:
      'The party is watching under cover and something goes wrong in front of them; do they keep the cover or break it to act?',
    prompt: 'hold cover or break it to intervene',
    fallback: {
      title: 'Hold the cover and stay watching',
      step: {
        action: 'observe',
        objective: 'keep the cover and keep watching, no matter what',
        completion: 'the cover holds and the watch continues',
        interaction: 'wait',
      },
    },
    options: [
      {
        key: 'distract',
        title: 'Create a quiet distraction',
        requires: ['Stealth'],
        step: {
          action: 'distract',
          objective: 'engineer a small distraction to help without showing your hand',
          completion: 'the situation eases and the cover survives',
          interaction: 'stealth',
        },
      },
      {
        key: 'signal',
        title: 'Pass a coded signal to an inside contact',
        requires: ['Speech'],
        require: { label: 'NPC', role: 'contact' },
        step: {
          action: 'signal',
          objective: 'slip a coded signal to your inside contact to act for you',
          completion: 'the contact handles it and the cover stays intact',
          interaction: 'dialogue',
        },
      },
      {
        key: 'break',
        title: 'Break cover to help (risky)',
        weight: 1,
        step: {
          action: 'intervene',
          objective: 'break cover and step in directly',
          completion: 'the party steps into the open',
          interaction: 'decision',
        },
        fail: { mode: 'blown', reason: 'breaking cover to help gave the whole operation away' },
      },
    ],
  }),

  // CHASE / PURSUIT: catch (or shake) a fleeing quarry.
  // Cut them off ahead (needs local knowledge), run them down (Survival)
  // fallback, or charge recklessly (fail: lost the trail).
  ...gatedBranchModule({
    // RISING, not falling: the chase is the APPROACH to the climax (cornering the
    // quarry). In falling it contradicted a climax that had already taken the quarry
    // ("run down and take the quarry" then "chase a fleeing quarry" — judge-flagged).
    key: 'sb-chase',
    title: 'Run down the quarry',
    stage: 'rising',
    description:
      'A quarry is fleeing and the party must catch them; the workable tactics depend on what they know and how hard they push.',
    prompt: 'how to catch the fleeing quarry',
    obstacle: {
      label: 'Foe',
      props: { role: lit('runner'), 'role:runner': lit(true), name: lit('the fleeing quarry') },
      edge: 'targets',
    },
    fallback: {
      title: 'Run them down on foot',
      step: {
        action: 'pursue',
        objective: 'keep pace and run the quarry down on foot',
        completion: 'the quarry tires and is overtaken',
        interaction: 'travel',
      },
      aux: {
        label: 'SkillCheck',
        props: { kind: lit('Survival'), difficulty: lit('moderate'), name: lit('the long pursuit') },
        edge: 'check',
      },
    },
    options: [
      {
        key: 'cutoff',
        title: 'Cut them off with local knowledge',
        requires: ['Investigation'],
        require: { label: 'Location', role: 'shortcut' },
        step: {
          action: 'intercept',
          objective: 'use a known shortcut to head the quarry off',
          completion: 'the party gets ahead and the quarry runs into the trap',
          interaction: 'travel',
        },
      },
      {
        key: 'corner',
        title: 'Box them into a dead end (force)',
        requires: ['Combat'],
        step: {
          action: 'corner',
          objective: 'drive the quarry into a dead end and take them',
          completion: 'the quarry is cornered with nowhere left to run',
          interaction: 'combat',
        },
      },
      {
        key: 'reckless',
        title: 'Charge headlong after them (risky)',
        weight: 1,
        forbid: { label: 'Location', role: 'shortcut' },
        step: {
          action: 'charge',
          objective: 'sprint blindly after the quarry through unknown ground',
          completion: 'the chase pushes on',
          interaction: 'travel',
        },
        fail: { mode: 'lost-the-trail', reason: 'a reckless charge through strange ground lost the trail for good' },
      },
    ],
  }),

  // SAFARI APPROACH: get close to a dangerous, wary subject without spooking it.
  // Approach downwind under cover (Stealth) fallback; lure it with bait (needs
  // bait); take it from range (Combat); or blunder up close (fail: it bolts/
  // attacks).
  ...gatedBranchModule({
    key: 'sb-approach',
    title: 'Approach the wary subject',
    stage: 'inciting',
    description:
      'A dangerous, easily-spooked subject must be approached; the safe openings depend on the party’s patience and what they brought.',
    prompt: 'how to approach without spooking it',
    obstacle: {
      label: 'Foe',
      props: { role: lit('subject'), 'role:subject': lit(true), name: lit('the wary subject') },
      edge: 'targets',
    },
    fallback: {
      title: 'Stalk in downwind under cover',
      step: {
        action: 'stalk',
        objective: 'work in slowly downwind, using every scrap of cover',
        completion: 'the party closes the distance unnoticed',
        interaction: 'stealth',
      },
    },
    options: [
      {
        key: 'bait',
        title: 'Draw it in with bait',
        requires: ['Survival'],
        require: { label: 'Item', role: 'bait' },
        step: {
          action: 'bait',
          objective: 'set out bait and let the subject come to you',
          completion: 'the subject takes the bait and comes within reach',
          interaction: 'wait',
        },
      },
      {
        key: 'range',
        title: 'Take it from range',
        requires: ['Combat'],
        step: {
          action: 'range',
          objective: 'hold back and deal with the subject from a safe distance',
          completion: 'the subject is dealt with before it ever closes',
          interaction: 'combat',
        },
      },
      {
        key: 'blunder',
        title: 'Walk straight up to it (risky)',
        weight: 1,
        forbid: { label: 'Item', role: 'bait' },
        step: {
          action: 'approach',
          objective: 'walk up to the subject in the open with nothing to draw it',
          completion: 'the approach is made',
          interaction: 'travel',
        },
        fail: { mode: 'spooked', reason: 'the careless approach spooked the subject and it turned on the party' },
      },
    ],
  }),

  // STANDOFF: how to defuse a tense standoff. NOT a fixed fork — an abstract
  // persistent Choice that accretes a RANDOM, REQUIREMENT-GATED subset of the
  // options below (sometimes two, sometimes five), each gated by capability and/or
  // an earlier-established fact (leverage, an ally), until `closeChoice` consumes
  // the open choice and no more options attach. Different seeds → different mixes;
  // the always-available withdraw fallback means the branch is never a dead end.
  ...gatedBranchModule({
    key: 'sb-standoff',
    title: 'Defuse the standoff',
    stage: 'falling',
    description:
      'A tense standoff blocks the way; which ways out are open depends on the party’s nerve, leverage, and allies. A random subset of the viable approaches is offered, and one resolves it.',
    prompt: 'how to defuse the standoff',
    obstacle: {
      label: 'Foe',
      props: { role: lit('antagonist'), 'role:antagonist': lit(true), name: lit('the standoff’s other side') },
      edge: 'targets',
    },
    fallback: {
      title: 'Give ground and withdraw',
      step: {
        action: 'withdraw',
        objective: 'give ground and slip away clean',
        completion: 'the party disengages without a shot fired',
        interaction: 'stealth',
      },
    },
    options: [
      {
        key: 'parley',
        title: 'Open a parley',
        requires: ['Speech'],
        step: {
          action: 'parley',
          objective: 'open a parley and look for common ground',
          completion: 'tempers cool and the standoff eases',
          interaction: 'dialogue',
        },
      },
      {
        key: 'overawe',
        title: 'Make a show of force',
        requires: ['Combat'],
        step: {
          action: 'overawe',
          objective: 'make a show of force so no one dares move',
          completion: 'the other side backs down rather than test it',
          interaction: 'combat',
        },
        aux: {
          label: 'Foe',
          props: { role: lit('enforcer'), 'role:enforcer': lit(true), name: lit('the enforcers') },
          edge: 'involves',
        },
      },
      {
        key: 'leverage',
        title: 'Lean on your leverage',
        requires: ['Speech'],
        require: { label: 'Item', role: 'leverage' },
        step: {
          action: 'pressure',
          objective: 'lean on the leverage you hold to force the other side to stand down',
          completion: 'they fold rather than see it used',
          interaction: 'dialogue',
        },
      },
      {
        key: 'mediate',
        title: 'Have an ally mediate',
        require: { label: 'NPC', role: 'ally' },
        step: {
          action: 'mediate',
          objective: 'have a trusted ally broker a way out of the standoff',
          completion: 'the ally talks both sides down',
          interaction: 'dialogue',
        },
      },
      {
        key: 'provoke',
        title: 'Call their bluff (risky)',
        weight: 1,
        forbid: { label: 'Item', role: 'leverage' },
        step: {
          action: 'provoke',
          objective: 'call their bluff with nothing to back it up',
          completion: 'the gamble is made',
          interaction: 'decision',
        },
        fail: { mode: 'shots-fired', reason: 'the bluff was called and the standoff turned bloody' },
      },
    ],
  }),

  // BREACH A LOCKED WAY — fully MATCH-DRIVEN against the world. seededSpineAxiom seeds
  // the world's actual ways to open a locked target Location (a key / a knower / a
  // document / an omen, by role). Each option REQUIRES one of those facts, so the
  // branch offers exactly the means the world provides — "use the key" only if a key
  // was seeded, "wring it from the one who knows" only if there is a knower, etc. The
  // stealth fallback ("find an unguarded way in") is the always-available last resort.
  ...gatedBranchModule({
    key: 'sb-breach-locked',
    title: 'Breach the locked way',
    stage: 'rising',
    weight: 25,
    description:
      'The way into the sealed place is shut; which means of opening it are available depends entirely on what the world offers.',
    prompt: 'how to open the locked way',
    fallback: {
      title: 'Find an unguarded way in',
      step: {
        action: 'sneak-in',
        objective: 'search the perimeter for an unguarded way in',
        completion: 'a gap in the seal is found',
        interaction: 'stealth',
      },
    },
    // The access options carry weight 5 (above the close-resolver) so that whenever the
    // world seeded that means of entry, the option reliably attaches — the branch
    // genuinely reflects the world's ways in, not just the stealth fallback.
    options: [
      {
        key: 'key',
        title: 'Open it with the key you carry',
        weight: 5,
        require: { label: 'Item', role: 'access-key' },
        step: {
          action: 'unlock',
          objective: 'open the locked way with the key you carry',
          completion: 'the way swings open',
          interaction: 'system',
        },
      },
      {
        key: 'interrogate',
        title: 'Wring the way in from the one who knows it',
        weight: 5,
        requires: ['Speech'],
        require: { label: 'NPC', role: 'way-knower' },
        step: {
          action: 'interrogate',
          objective: 'wring the way in out of the one who knows it',
          completion: 'the secret of the way is given up',
          interaction: 'dialogue',
        },
      },
      {
        key: 'read',
        title: 'Read where the way is written',
        weight: 5,
        requires: ['Investigation'],
        require: { label: 'Item', role: 'way-document' },
        step: {
          action: 'decipher',
          objective: 'find and read the record where the way in is written',
          completion: 'the way in is deciphered',
          interaction: 'skillcheck',
        },
      },
      {
        key: 'divine',
        title: 'Divine the way in',
        weight: 5,
        requires: ['SkillCheck'],
        require: { label: 'Item', role: 'omen' },
        step: {
          action: 'divine',
          objective: 'read the omen to divine the hidden way in',
          completion: 'the way reveals itself',
          interaction: 'skillcheck',
        },
      },
    ],
  }),

  // BRACE FOR THE ASSAULT — a defend-quest choice in the rising stage (defend
  // otherwise had only the falling standoff for agency). How the party readies the
  // position shapes the fight: fortify (fallback), trap the first wave, get the
  // helpless clear, rally the levy (if one was raised), or sally out and gamble.
  ...gatedBranchModule({
    key: 'sb-hold-line',
    title: 'Brace for the assault',
    stage: 'rising',
    description:
      'The assault is coming; how the party braces shapes the fight. The viable preparations depend on hands, time, and nerve.',
    prompt: 'how to brace for the assault',
    obstacle: {
      label: 'Foe',
      props: { role: lit('attacker'), 'role:attacker': lit(true), name: lit('the coming assault') },
      edge: 'targets',
    },
    fallback: {
      title: 'Shore up the defenses',
      step: {
        action: 'fortify',
        objective: 'shore up the walls and choke-points before they hit',
        completion: 'the position is as ready as it will be',
        interaction: 'system',
      },
    },
    options: [
      {
        key: 'ambush',
        title: 'Trap the first wave',
        requires: ['Combat'],
        step: {
          action: 'ambush',
          objective: 'set a trap to break the first wave before it lands',
          completion: 'the first wave walks into the trap',
          interaction: 'combat',
        },
        aux: {
          label: 'Foe',
          props: { role: lit('vanguard'), 'role:vanguard': lit(true), name: lit('the enemy vanguard') },
          edge: 'involves',
        },
      },
      {
        key: 'evacuate',
        title: 'Get the helpless clear',
        requires: ['Speech'],
        step: {
          action: 'evacuate',
          objective: 'get the non-combatants clear before the lines close',
          completion: 'the helpless are out of harm’s way',
          interaction: 'escort',
        },
      },
      {
        key: 'rally',
        title: 'Rally the wavering defenders',
        requires: ['Speech'],
        require: { label: 'NPC', role: 'levy' },
        step: {
          action: 'rally',
          objective: 'steady the wavering defenders before the storm breaks',
          completion: 'the line holds firm',
          interaction: 'dialogue',
        },
      },
      {
        key: 'gamble',
        title: 'Sally out and hit them first (risky)',
        weight: 1,
        step: {
          action: 'sally',
          objective: 'throw the gates wide and hit them before they form up',
          completion: 'the sally is launched',
          interaction: 'combat',
        },
        fail: { mode: 'overrun', reason: 'the sally left the walls thin and the assault poured through' },
      },
    ],
  }),
]
