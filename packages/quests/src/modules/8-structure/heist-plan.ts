import { lit, pn } from 'graph-grammar'
import { matchModule, roleProps, type BeatDescriptor } from '../kit.ts'

// ============================================================================
// HEIST ARCHITECTURE — the planning that makes a heist a HEIST and not a fetch.
//
// A fetch is "go where the thing lies and bring it back". A heist is about the JOB: the prize sits in
// a secured VAULT (a `vault` sub-location `within` a settlement, holding the `role:prize` Item), and
// getting to it is the puzzle. These beats MATCH the real vault architecture seeded in the world and
// build the crew + the way in around it:
//
//   • CASE the vault            — study the strongroom and its approaches.
//   • LEARN the hidden passage  — wring the secret way in from whoever holds it (a Knowledge `about`
//                                 the vault) → a covert entry the front door never offers.
//   • RECRUIT a locksmith       — a specialist to crack the front lock (a vault has no loose key).
//   • BRIBE a low-honour guard  — buy quiet entry from a guard ON the vault whose honour is for sale.
//   • LINE UP a fence (falling) — arrange a buyer to move the prize the moment it is lifted.
//
// Every beat is ANCHORED to the quest's actual vault by matching `Item[role:prize] -at-> the vault`,
// so it can never case the wrong strongroom, and leaves a trail (cased / passageKnown / bribed / a
// crew role) the rest of the heist can read. Uncapped, so the architecture reliably manifests rather
// than competing for the rising fill cap. Scoped to `heist` in the registry.
// ============================================================================

export const modules: BeatDescriptor[] = [
  // CASE THE VAULT — study the strongroom and how it is reached before committing to a way in.
  matchModule({
    key: 'hs-case-the-vault',
    title: 'Case the vault',
    stage: 'rising',
    weight: 4,
    uncapped: true,
    requires: ['Stealth'],
    description:
      'Study the secured strongroom that holds the prize — its lock, its guards, its approaches — so the crew goes in knowing the ground. Matches the quest’s real vault.',
    step: {
      action: 'case',
      objective: 'case the strongroom that holds the prize and map every way in',
      completion: 'the vault’s defences and approaches are known',
      interaction: 'stealth',
      check: { skill: 'stealth', difficulty: 'moderate' },
    },
    match: {
      nodes: [
        { id: 'prize', label: 'Item', where: [{ key: 'role:prize', op: 'eq', value: true }] },
        {
          id: 'vault',
          label: 'Location',
          where: [
            { key: 'vault', op: 'eq', value: true },
            { key: 'cased', op: 'absent' },
          ],
          set: { cased: lit(true) },
        },
      ],
      edges: [{ from: 'prize', to: 'vault', label: 'at' }],
    },
    links: [{ to: 'vault', label: 'moves_to' }],
    motivation: { drive: 'to know the strongroom cold before risking the job', toward: 'vault' },
  }),

  // LEARN THE HIDDEN PASSAGE — get the covert way in from whoever holds the secret (gated knowledge).
  matchModule({
    key: 'hs-learn-secret-way',
    title: 'Learn the hidden way in',
    stage: 'rising',
    weight: 4,
    uncapped: true,
    requires: ['Investigation'],
    description:
      'A hidden passage leads into the vault — but its way is known only to one person. Win the secret from them and a covert entry opens that the front door never offers. Matches the real passage-secret about the quest’s vault and its holder.',
    step: {
      action: 'learn',
      objective: 'win the secret of the hidden passage into the vault from the one who knows it',
      completion: 'the covert way into the vault is known',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        { id: 'prize', label: 'Item', where: [{ key: 'role:prize', op: 'eq', value: true }] },
        {
          id: 'vault',
          label: 'Location',
          where: [
            { key: 'vault', op: 'eq', value: true },
            { key: 'passageKnown', op: 'absent' },
          ],
          set: { passageKnown: lit(true) },
        },
        { id: 'secret', label: 'Knowledge', where: [] },
        { id: 'holder', label: 'NPC', where: [] },
      ],
      edges: [
        { from: 'prize', to: 'vault', label: 'at' },
        { from: 'secret', to: 'vault', label: 'about' },
        { from: 'secret', to: 'holder', label: 'known_by' },
      ],
      // A player who ALREADY knows hidden passages has no need to learn this one — the hidden slip
      // (hs-slip-known-passage) covers them instead, so the learn beat stands down.
      nac: [
        {
          nodes: [pn('self', 'Player', { predicates: [{ key: 'knowsSecretWays', op: 'eq', value: true }] })],
          edges: [],
        },
      ],
    },
    links: [
      { to: 'holder', label: 'involves' },
      { to: 'vault', label: 'targets' },
    ],
    motivation: { drive: 'to slip in unseen by the way only one soul knows', toward: 'holder' },
  }),

  // SLIP THROUGH THE HIDDEN PASSAGE — the PAYOFF of learning the secret way: a covert entry that is
  // available ONLY if the passage-secret was won (the vault is `passageKnown`). A real prerequisite
  // chain — learn-the-way (provide) → slip-through (require) — and the heist's quiet way in.
  matchModule({
    key: 'hs-slip-through-passage',
    title: 'Slip in through the hidden passage',
    stage: 'rising',
    weight: 4,
    uncapped: true,
    requires: ['Stealth'],
    description:
      'With the hidden passage’s secret in hand, slip into the vault unseen — a covert entry the front door never offers. Fires only when the passage-secret was learned (the vault is passageKnown).',
    step: {
      action: 'slip-in',
      objective: 'slip into the vault unseen through the hidden passage whose secret you won',
      completion: 'the party is inside, unseen, by the way only one soul knew',
      interaction: 'stealth',
      check: { skill: 'stealth', difficulty: 'moderate' },
    },
    match: {
      nodes: [
        { id: 'prize', label: 'Item', where: [{ key: 'role:prize', op: 'eq', value: true }] },
        {
          id: 'vault',
          label: 'Location',
          where: [
            { key: 'vault', op: 'eq', value: true },
            { key: 'passageKnown', op: 'eq', value: true }, // GATE: only if the secret was learned
            { key: 'entered', op: 'absent' },
          ],
          set: { entered: lit(true) },
        },
      ],
      edges: [{ from: 'prize', to: 'vault', label: 'at' }],
    },
    links: [{ to: 'vault', label: 'moves_to' }],
    motivation: { drive: 'to be inside before anyone knows the job has begun', toward: 'vault' },
  }),

  // ALREADY KNOW THE WAY — a HIDDEN, player-exclusive option. If THIS player already knows hidden
  // passages (Player.knowsSecretWays — rolled at generation), the covert entry is open from the
  // START, with no need to learn it first. Marked hidden:true so reify flags it as a hidden way only
  // this player can take. A different player, lacking the knack, must do the learn beat instead.
  matchModule({
    key: 'hs-slip-known-passage',
    title: 'Slip in by a way you already know',
    stage: 'rising',
    weight: 4,
    uncapped: true,
    requires: ['Stealth'],
    description:
      'A player who already knows hidden passages (knowsSecretWays) can slip straight into the vault by a covert way — no scouting the secret out first. A hidden, player-exclusive shortcut into the job.',
    step: {
      action: 'slip-known',
      objective: 'slip into the vault by a hidden way you already know',
      completion: 'you are inside unseen — a way only you knew was even there',
      interaction: 'stealth',
      check: { skill: 'stealth', difficulty: 'moderate' },
      hidden: true,
    },
    match: {
      nodes: [
        { id: 'self', label: 'Player', where: [{ key: 'knowsSecretWays', op: 'eq', value: true }] },
        { id: 'prize', label: 'Item', where: [{ key: 'role:prize', op: 'eq', value: true }] },
        {
          id: 'vault',
          label: 'Location',
          where: [
            { key: 'vault', op: 'eq', value: true },
            { key: 'entered', op: 'absent' },
          ],
          set: { entered: lit(true) },
        },
      ],
      edges: [{ from: 'prize', to: 'vault', label: 'at' }],
    },
    links: [{ to: 'vault', label: 'moves_to' }],
    motivation: { drive: 'to walk a hidden road into the vault that only you know is there', toward: 'vault' },
  }),

  // RECRUIT A LOCKSMITH — a specialist for the front lock (a vault has no loose key to find).
  matchModule({
    key: 'hs-recruit-locksmith',
    title: 'Recruit a locksmith',
    stage: 'rising',
    weight: 4,
    uncapped: true,
    requires: ['Dialogue'],
    description:
      'A vault’s lock yields to no found key — it wants a craftsman. Bring a real locksmith onto the crew to crack the front lock when the time comes. Matches the world’s locksmith.',
    step: {
      action: 'recruit',
      objective: 'bring a locksmith onto the crew to crack the vault’s lock',
      completion: 'a locksmith is on the crew, ready to work the lock',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        {
          id: 'smith',
          label: 'NPC',
          where: [
            { key: 'job', op: 'eq', value: 'locksmith' },
            { key: 'role', op: 'absent' },
          ],
          set: roleProps('crew'),
        },
      ],
    },
    links: [{ to: 'smith', label: 'involves' }],
    motivation: { drive: 'to have the lock cracked clean when the moment comes', toward: 'smith' },
  }),

  // BRIBE A LOW-HONOUR GUARD — buy quiet entry from a guard on the vault whose honour is for sale.
  matchModule({
    key: 'hs-bribe-guard',
    title: 'Bribe a guard',
    stage: 'rising',
    weight: 3,
    uncapped: true,
    requires: ['Dialogue'],
    description:
      'A guard on the vault with little honour can be bought — coin for a blind eye and an open door. Matches a real low-honour guard ON the quest’s vault.',
    step: {
      action: 'bribe',
      objective: 'buy a blind eye and quiet entry from a guard on the vault whose honour is for sale',
      completion: 'a guard is bought — the door will be open and unwatched',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        { id: 'prize', label: 'Item', where: [{ key: 'role:prize', op: 'eq', value: true }] },
        { id: 'vault', label: 'Location', where: [{ key: 'vault', op: 'eq', value: true }] },
        {
          id: 'guard',
          label: 'NPC',
          where: [
            { key: 'job', op: 'eq', value: 'guard' },
            { key: 'honor', op: 'lte', value: 30 },
            { key: 'bribed', op: 'absent' },
          ],
          set: { bribed: lit(true), ...roleProps('bought-guard') },
        },
      ],
      edges: [
        { from: 'prize', to: 'vault', label: 'at' },
        { from: 'guard', to: 'vault', label: 'guards' },
      ],
    },
    links: [{ to: 'guard', label: 'involves' }],
    motivation: { drive: 'to walk in past a watch that has been paid to look away', toward: 'guard' },
  }),

  // LINE UP A FENCE (falling) — arrange a buyer to move the prize the moment it is lifted.
  matchModule({
    key: 'hs-line-up-fence',
    title: 'Line up a fence',
    stage: 'falling',
    weight: 4,
    uncapped: true,
    requires: ['Dialogue'],
    description:
      'A lifted prize is worthless until it is moved. Arrange a real fence to take it off your hands and turn the haul into coin. Matches the world’s fence.',
    step: {
      action: 'arrange',
      objective: 'line up a fence to move the prize the moment it is lifted',
      completion: 'a buyer is ready — the haul has somewhere to go',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        {
          id: 'fence',
          label: 'NPC',
          where: [
            { key: 'job', op: 'eq', value: 'fence' },
            { key: 'role', op: 'absent' },
          ],
          set: roleProps('crew'),
        },
      ],
    },
    links: [{ to: 'fence', label: 'involves' }],
    motivation: { drive: 'to have a buyer waiting before the prize is even in hand', toward: 'fence' },
  }),
]
