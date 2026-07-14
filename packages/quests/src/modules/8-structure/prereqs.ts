import { lit, rn, re } from 'graph-grammar'
import { provideRequireModule, type BeatDescriptor } from '../kit.ts'

// Each reifies a FACT EARLY (an item/role/flag) that UNLOCKS a later path: the consumer beat matches
// that fact (label+role) and links `requires`, so the gated path is available
// ONLY when the earlier fact was established. If the provide beat never fired,
// the require beat simply has nothing to match — the later path is unavailable,
// and the spine closes normally via resolveStage. Emergent path availability,
// NOT scripted plot replicas.
//
// Every provider runs in 'inciting' or 'rising' and the consumer in 'falling'
// (the provide stage strictly precedes the require stage; the climax slot is
// left as goal-only). Providers carry a 3-5 weight so the fact is established
// often enough that the require path actually appears. Reward nodes are bare
// (role only); named actors are materialised with a `name`; no fabricated
// numbers anywhere.
export const PREREQ_MODULES: BeatDescriptor[] = [
  // Evidence (Elementary): gather the evidence in the rising action, then present
  // the proof in the falling action — accusation only lands if the proof exists.
  provideRequireModule({
    key: 'sp-evidence',
    title: 'Evidence chain',
    requires: ['Investigation', 'Speech'],
    provide: {
      stage: 'rising',
      weight: 4,
      description:
        'Comb the scene and the records for hard evidence — reified as an Item(role:evidence) a later beat can present. Without this beat, there is nothing to present.',
      step: {
        action: 'gather',
        objective: 'gather hard evidence of what really happened',
        completion: 'the party holds proof',
        interaction: 'skillcheck',
        check: { skill: 'insight', difficulty: 'moderate' },
      },
      provides: { label: 'Item', role: 'evidence', edge: 'targets' },
    },
    require: {
      stage: 'falling',
      description:
        'Lay the evidence before whoever decides — only possible once proof was gathered earlier; the proof is consumed as the case is made.',
      step: {
        action: 'present',
        objective: 'present the proof and name the guilty party',
        completion: 'the case is made and the truth lands',
        interaction: 'dialogue',
      },
      needs: { label: 'Item', role: 'evidence' },
    },
  }),

  // Key / access (Delver's Dungeon / Breaking & Entering): find the key in the
  // rising action; open the sealed way in the falling action — the sealed way
  // can only be opened if the key was found.
  provideRequireModule({
    key: 'sp-key',
    title: 'Key and sealed way',
    requires: ['ItemAcquisition'],
    provide: {
      stage: 'rising',
      weight: 4,
      description:
        'Recover the key that fits the sealed way — reified as an Item(role:key) a later beat consumes. No key, no opening.',
      step: {
        action: 'recover',
        objective: 'recover the key that fits the sealed way',
        completion: 'the key is in hand',
        interaction: 'acquisition',
      },
      provides: { label: 'Item', role: 'key', edge: 'targets' },
    },
    require: {
      stage: 'falling',
      description:
        'Use the key to open the sealed way — available only if the key was recovered; opens onto the inner place beyond.',
      step: {
        action: 'unlock',
        objective: 'open the sealed way with the key you carry',
        completion: 'the sealed way swings open',
        interaction: 'system',
      },
      needs: { label: 'Item', role: 'key' },
      nodes: [
        rn('inner', 'Location', {
          setProps: { name: lit('the place beyond the sealed way'), role: lit('inner'), 'role:inner': lit(true) },
        }),
      ],
      edges: [re('e_inner', 'm', 'inner', { label: 'moves_to', directed: true })],
    },
  }),

  // Intel (Capture the Flag / Ounces of Prevention): scout the enemy's weakness
  // in the rising action; exploit it in the falling action — the exploit path is
  // gated on having scouted the weakness.
  provideRequireModule({
    key: 'sp-intel',
    title: 'Weakness intel',
    requires: ['Investigation', 'Stealth'],
    provide: {
      stage: 'rising',
      weight: 4,
      description:
        'Slip close and study the opposition for a flaw — reified as an Item(role:intel) a later beat exploits. Skip this and there is no flaw on record to use.',
      step: {
        action: 'scout',
        objective: 'scout the opposition for an exploitable weakness',
        completion: 'the weakness is known',
        interaction: 'stealth',
        check: { skill: 'stealth', difficulty: 'moderate' },
      },
      provides: { label: 'Item', role: 'intel', edge: 'targets' },
    },
    require: {
      stage: 'falling',
      description:
        'Strike at the weakness you charted — only possible if the weakness was scouted; the intel is spent making the move.',
      step: {
        action: 'exploit',
        objective: 'exploit the weakness you charted earlier',
        completion: 'the opposition is caught off balance',
        interaction: 'system',
      },
      needs: { label: 'Item', role: 'intel' },
    },
  }),

  // Lore (Quest for the Hoozits / Most Peculiar Momma): learn the lore in the
  // inciting action; use it to end the threat in the falling action — the
  // ritual / true-name path is unavailable without the lore.
  provideRequireModule({
    key: 'sp-lore',
    title: 'Lore and its undoing',
    requires: ['Investigation'],
    provide: {
      stage: 'inciting',
      weight: 5,
      description:
        'Track down the old lore about the threat — reified as an Item(role:lore) a later beat invokes. Without learning it, the undoing it describes is never available.',
      step: {
        action: 'study',
        objective: 'learn the old lore that governs the threat',
        completion: 'the lore is understood',
        interaction: 'skillcheck',
        check: { skill: 'lore', difficulty: 'moderate' },
      },
      provides: { label: 'Item', role: 'lore', edge: 'targets' },
    },
    require: {
      stage: 'falling',
      description:
        'Enact what the lore prescribes to undo the threat — available only if the lore was learned; the lore is spent in the working.',
      step: {
        action: 'invoke',
        objective: 'use the lore to undo the threat for good',
        completion: 'the threat is unmade as the lore foretold',
        interaction: 'skillcheck',
        check: { skill: 'lore', difficulty: 'hard' },
      },
      needs: { label: 'Item', role: 'lore' },
    },
  }),

  // Allies / forces (Help is on the Way / Capture the Flag): raise a levy in the
  // rising action; commit it in the falling action — the assault-in-numbers path
  // exists only if a force was raised.
  provideRequireModule({
    key: 'sp-levy',
    title: 'Raise and commit a force',
    requires: ['Faction'],
    provide: {
      stage: 'rising',
      weight: 4,
      description:
        'Rally a band to the cause — materialised as an NPC(role:levy) named for the muster, that a later beat commits. No muster, no force to send in.',
      step: {
        action: 'rally',
        objective: 'rally a force willing to fight for the cause',
        completion: 'a force stands ready',
        interaction: 'dialogue',
      },
      provides: { label: 'NPC', role: 'levy', edge: 'involves' },
    },
    require: {
      stage: 'falling',
      description:
        'Throw the raised force into the decisive push — available only if a force was rallied; the levy is committed to the fight.',
      step: {
        action: 'commit',
        objective: 'commit the force you raised to the decisive push',
        completion: 'the force is in the field and the line breaks',
        interaction: 'combat',
      },
      needs: { label: 'NPC', role: 'levy' },
    },
  }),

  // Antidote / cure (a poisoning or affliction plot): brew the cure in the rising
  // action; administer it in the falling action — the patient can only be saved
  // if the cure was prepared.
  provideRequireModule({
    key: 'sp-antidote',
    title: 'Cure and its use',
    requires: ['Crafting', 'Survival'],
    provide: {
      stage: 'rising',
      weight: 4,
      description:
        'Gather the reagents and brew the cure for the affliction — reified as an Item(role:cure) a later beat administers. Without brewing it, there is nothing to administer.',
      step: {
        action: 'brew',
        objective: 'brew the cure for the affliction',
        completion: 'a working cure is prepared',
        interaction: 'skillcheck',
        check: { skill: 'survival', difficulty: 'moderate' },
      },
      provides: { label: 'Item', role: 'cure', edge: 'targets' },
    },
    require: {
      stage: 'falling',
      description:
        'Administer the cure to the afflicted — available only if the cure was brewed; the cure is used up saving the patient (a materialised NPC).',
      step: {
        action: 'administer',
        objective: 'administer the cure to the afflicted in time',
        completion: 'the affliction breaks and the patient pulls through',
        interaction: 'system',
      },
      needs: { label: 'Item', role: 'cure' },
      nodes: [
        rn('patient', 'NPC', {
          setProps: { name: lit('the afflicted one'), role: lit('patient'), 'role:patient': lit(true) },
        }),
      ],
      edges: [re('e_patient', 'm', 'patient', { label: 'involves', directed: true })],
    },
  }),

  // Safe-passage token (a writ / sigil / password plot): secure the token in the
  // rising action; present it at the watched threshold in the falling action —
  // the party is only waved through if they hold the token.
  provideRequireModule({
    key: 'sp-passage-token',
    title: 'Safe-passage token',
    requires: ['Speech'],
    provide: {
      stage: 'rising',
      weight: 4,
      description:
        'Obtain the token that grants safe passage — a writ, sigil, or watchword reified as an Item(role:token) a later beat presents. Without it, the guarded threshold cannot be passed openly.',
      step: {
        // Talking a token out of whoever grants it — a persuasion call grounds the beat (something
        // to roll) since the token, not a bound NPC, is what the beat produces.
        action: 'secure',
        objective: 'secure a token that grants safe passage',
        completion: 'the safe-passage token is in hand',
        interaction: 'dialogue',
        check: { skill: 'persuasion', difficulty: 'moderate' },
      },
      provides: { label: 'Item', role: 'token', edge: 'targets' },
    },
    require: {
      stage: 'falling',
      description:
        'Show the token at the watched threshold to pass unchallenged — available only if the token was secured; the guard is a materialised NPC who lets the party through.',
      step: {
        action: 'present',
        objective: 'present the token at the watched threshold',
        completion: 'the party is recognised and waved through',
        interaction: 'dialogue',
      },
      needs: { label: 'Item', role: 'token' },
      nodes: [
        rn('warden', 'NPC', {
          setProps: { name: lit('the threshold warden'), role: lit('warden'), 'role:warden': lit(true) },
        }),
      ],
      edges: [re('e_warden', 'm', 'warden', { label: 'involves', directed: true })],
    },
  }),

  // Sympathetic witness (a trial / vindication plot): win over a witness in the
  // inciting action; have them testify in the falling action — the testimony
  // path only opens if a witness was won over.
  provideRequireModule({
    key: 'sp-witness',
    title: 'Witness and testimony',
    requires: ['Speech', 'Investigation'],
    provide: {
      stage: 'inciting',
      weight: 4,
      description:
        'Win over someone who saw the truth and will speak to it — materialised as an NPC(role:witness) named for the role, that a later beat calls to testify. No witness won, no testimony to give.',
      step: {
        action: 'persuade',
        objective: 'win over someone willing to testify to the truth',
        completion: 'a sympathetic witness will speak',
        interaction: 'dialogue',
      },
      provides: { label: 'NPC', role: 'witness', edge: 'involves' },
    },
    require: {
      stage: 'falling',
      description:
        'Call the witness to testify when it counts — available only if a witness was won over earlier; their account turns the matter.',
      step: {
        action: 'testify',
        objective: 'have the witness give their account when it counts',
        completion: 'the testimony is heard and the matter turns',
        interaction: 'dialogue',
      },
      needs: { label: 'NPC', role: 'witness' },
    },
  }),
]
