import { type BeatDescriptor, parallelModule, reconcileModule } from '../kit.ts'

// STRUCTURE layer — PARALLEL (AND-fork) + RECONCILIATION modules.
//
// These are abstract, composable quest-STRUCTURE primitives mined from recurring
// shapes across "The Big List of RPG Plots" — generic reusable structures, NOT
// plot replicas.
//
// PARALLEL modules lay an AND-fork: 2-4 objectives that all run concurrently and
// barrier-join (regroup) before the spine proceeds — used wherever a single beat
// should fan out into simultaneous fronts (an assault prep, a rescue, running an
// operation, a multi-front investigation). Placed at 'rising' (prep work) so the
// fronts converge before the climax.
//
// RECONCILIATION modules are NAC-gated repairs at 'falling': each fires ONLY if
// no entity ever picked up the organically-produced role (e.g. nobody gathered
// 'intel'), and improvises a fresh, DISTINCTLY-roled stand-in (e.g. 'guesswork')
// so a secondary invariant still holds. The create.role is always distinct from
// any organic role so the rule never pre-blocks itself.
export const PARALLEL_MODULES: BeatDescriptor[] = [
  // --- PARALLEL (AND-fork) ----------------------------------------------------

  // Assault prep (Capture the Flag): three fronts that must all be set before the
  // strike — hold the perimeter, knock out the defenses, take and keep the centre.
  parallelModule({
    key: 'sl-assault-prep',
    title: 'Coordinate the assault',
    stage: 'rising',
    weight: 2,
    requires: ['Combat', 'Travel'],
    description:
      'The strike needs several fronts ready at once: lock down the perimeter, knock out the defenses, and take the centre. The assault waits at the regroup until every front is in place.',
    prompt: 'set the assault in motion on every front',
    objectives: [
      { name: 'perimeter', objective: 'one group seals the perimeter so nothing slips in or out' },
      { name: 'defenses', objective: 'another group disables the defenses guarding the objective' },
      { name: 'center', objective: 'a third takes and holds the centre ground' },
    ],
  }),

  // Rescue under siege (Help is on the Way): free the captives, pin the captors,
  // and clear a way out — all at once, under pressure.
  parallelModule({
    key: 'sl-rescue-siege',
    title: 'Mount the rescue',
    stage: 'rising',
    weight: 2,
    requires: ['Combat', 'Stealth', 'Escort'],
    description:
      'A rescue under fire fans out into simultaneous tasks: get the held free, pin the captors so they cannot give chase, and clear an exit. Nobody leaves until all three are done.',
    prompt: 'carry out the rescue on every front',
    objectives: [
      { name: 'free', objective: 'one group reaches and frees those being held' },
      { name: 'pin', objective: 'another group pins the captors down' },
      { name: 'exit', objective: 'a third clears and holds an exit route' },
    ],
  }),

  // Running an operation (Good Housekeeping): keep a going concern afloat — win
  // over the staff, steady the books, and fend off rivals, concurrently.
  // Running a going concern only makes sense once the party HAS one. This fork
  // REQUIRES a Faction(role:operation) — established by the ph-put-in-charge hook
  // ("put in charge of an operation") — so it never fires generically; if the party
  // was never put in charge, there is nothing to run and the fork stays dormant.
  // Its objectives are about the operation the party now holds, not abstract "staff".
  parallelModule({
    key: 'sl-run-operation',
    title: 'Run the operation',
    stage: 'rising',
    weight: 2,
    requires: ['Speech', 'Faction'],
    require: { label: 'Faction', role: 'operation' },
    description:
      'Now answerable for the operation, the party must hold it together on every front at once: keep its people loyal, keep it supplied and solvent, and fend off the rivals moving to seize it. The operation is only stable once all three hold.',
    prompt: 'hold the operation in your charge together on every front',
    objectives: [
      { name: 'people', objective: 'one effort keeps the operation’s people loyal and paid' },
      { name: 'solvency', objective: 'another keeps the operation supplied and solvent' },
      { name: 'rivals', objective: 'a third fends off the rivals moving to seize the operation' },
    ],
  }),

  // Multi-front investigation (Elementary / Most Peculiar Momma): pursue the case
  // on parallel tracks — witnesses, the scene, and the source of the trail.
  parallelModule({
    key: 'sl-multi-investigation',
    title: 'Work the case on every front',
    stage: 'rising',
    weight: 2,
    requires: ['Investigation', 'Speech'],
    description:
      'The case breaks open faster on parallel tracks: interview the witnesses, secure the scene before it is spoiled, and trace the source of the trail. The picture only comes together once every track has reported in.',
    prompt: 'pursue the case along every track at once',
    objectives: [
      { name: 'witnesses', objective: 'one investigator interviews the witnesses' },
      { name: 'scene', objective: 'another secures the scene before it is disturbed' },
      { name: 'source', objective: 'a third traces the source of the trail' },
    ],
  }),

  // --- RECONCILIATION (NAC-gated repair at 'falling') -------------------------

  // No intel gathered → act on guesswork. If no recon ever produced an intel
  // Item, the party commits on instinct alone (role:'guesswork' — distinct from
  // 'intel' so this never pre-blocks).
  reconcileModule({
    key: 'sl-act-on-guesswork',
    title: 'Act on guesswork',
    stage: 'falling',
    requires: ['SkillCheck'],
    description:
      'No intel was ever gathered, so the party commits on instinct — piecing together a best guess (role:guesswork) to act on instead of hard information. Emergent repair of a missing intel.',
    step: {
      action: 'improvise',
      objective: 'piece together a best guess and commit to it without solid intel',
      completion: 'the party acts on guesswork',
      interaction: 'skillcheck',
      check: { skill: 'wits', difficulty: 'moderate' },
    },
    expect: { label: 'Item', role: 'intel' },
    create: { role: 'guesswork', edge: 'targets' },
  }),

  // No allies raised → press conscripts. If no levy of allies was ever raised,
  // round up whatever bodies are at hand (role:'conscripts').
  reconcileModule({
    key: 'sl-press-conscripts',
    title: 'Press conscripts',
    stage: 'falling',
    requires: ['Faction', 'Dialogue'],
    description:
      'No proper levy of allies was ever raised, so the party rounds up whatever bodies are at hand and presses them into service (role:conscripts). Emergent repair of a missing levy.',
    step: {
      action: 'conscript',
      objective: 'round up whatever bodies are at hand and press them into service',
      completion: 'a ragtag force of conscripts is mustered',
      interaction: 'dialogue',
    },
    expect: { label: 'NPC', role: 'levy' },
    create: { role: 'conscripts', edge: 'involves' },
  }),

  // No evidence → rely on testimony. If no hard evidence Item was ever secured,
  // the case rests on word of mouth instead (role:'hearsay').
  reconcileModule({
    key: 'sl-rely-on-testimony',
    title: 'Rely on testimony',
    stage: 'falling',
    requires: ['Speech', 'Investigation'],
    description:
      'No hard evidence was ever secured, so the case has to rest on word of mouth — testimony and rumour (role:hearsay) standing in for proof. Emergent repair of missing evidence.',
    step: {
      // Making a case on hearsay is an oratory call — a check grounds it, the "opposition" here being
      // the court of opinion rather than one bound NPC.
      action: 'testify',
      objective: 'build the case on testimony and rumour since no hard evidence exists',
      completion: 'the case rests on hearsay',
      interaction: 'dialogue',
      check: { skill: 'oratory', difficulty: 'moderate' },
    },
    expect: { label: 'Item', role: 'evidence' },
    create: { role: 'hearsay', edge: 'targets' },
  }),

  // No key recovered → force the sealed way. The reconcile is gated to fire ONLY after
  // rising has closed (notWhile:'RisingSlot'), so the rising sp-key provider has already
  // had its chance: if a key was recovered (role:key) the expect-NAC suppresses this; if
  // not, the party forces the way by main strength. Reworded to NOT presuppose a failed
  // search ("force … rather than seek a key"), so it reads as a chosen approach, never a
  // contradiction. Pairs with sp-key (heist/escape/fetch); explore uses sb-breach-locked.
  reconcileModule({
    key: 'sl-force-the-lock',
    title: 'Force the sealed way',
    stage: 'falling',
    requires: ['Combat'],
    weight: 8,
    notWhile: 'RisingSlot',
    description:
      'No key was recovered, so rather than seek one the party forces the sealed way open by main strength (role:brute-force). Emergent alternative to the key path, gated to fire only once the key-recovery stage has closed.',
    step: {
      action: 'force',
      objective: 'force the sealed way open by main strength rather than seek a key',
      completion: 'the way is broken open',
      interaction: 'combat',
    },
    expect: { label: 'Item', role: 'key' },
    create: { role: 'brute-force', edge: 'targets' },
  }),
]
