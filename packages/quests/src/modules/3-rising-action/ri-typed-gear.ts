import { rn, re, lit } from 'graph-grammar'
import { beatModule, roleProps, type BeatDescriptor } from '../kit.ts'

// ============================================================================
// OBJECTIVE-TYPED GEAR — preparation that MATCHES the job, and pays off later.
//
// The old `ri-acquire-gear` minted "the needed gear" with no tie to the quest and no
// consequence. Real prep is specific: you forge a weapon to fell THIS quarry; you assemble
// tools to crack THIS vault. And it is OPTIONAL — a fork in the path:
//
//   • the PROVIDER (rising, low weight) matches the real objective and mints gear TYPED to it
//     (a `role:<x>-gear` Item that `targets` the objective). Because it is low-weight and
//     competes for the rising slot, it fires on SOME runs and not others — the party either
//     takes the time to prepare or presses on light.
//   • the PAYOFF (falling) REQUIRES that gear (matches the `role:<x>-gear` Item, links `requires`).
//     It can only fire when the gear was actually secured — so skipping the prep LOCKS the
//     advantaged beat out of the story entirely. Prepare, and a barrier later falls cheaply;
//     skip it, and that easier path simply does not exist.
//
// This is the branching-with-consequences the gear was always meant to be: a real earlier choice
// whose payoff is gated on having made it.
// ============================================================================

/** OPTIONAL prep beat: match the objective (`targetRole`) and mint gear TYPED to it. Low weight,
 *  so it is a genuine fork — the party may or may not take the time. `toward: 'ref0'` aims the
 *  motive at the matched objective (the first ref). */
function provider(d: {
  key: string
  title: string
  targetLabel: 'Foe' | 'Item' | 'NPC' | 'Location'
  targetRole: string
  gearRole: string
  gearName: string
  objective: string
  completion: string
  drive: string
  requires?: ('ItemAcquisition' | 'Stealth' | 'Combat')[]
}): BeatDescriptor {
  return beatModule({
    key: d.key,
    title: d.title,
    stage: 'rising',
    requires: d.requires ?? ['ItemAcquisition'],
    // Mid-range weight: high enough that arming-up is a real, reasonably-frequent choice, low
    // enough that plenty of runs still go in light — so the gated payoff is genuinely sometimes
    // present, sometimes locked out, rather than always-on or vanishingly rare.
    weight: 5,
    description:
      'Optional preparation matched to the objective — mints gear typed to THIS job (a weapon for the quarry, tools for the vault). Skippable; a later payoff is gated on having taken it.',
    step: { action: 'equip', objective: d.objective, completion: d.completion, interaction: 'acquisition' },
    refs: [{ label: d.targetLabel, role: d.targetRole, edge: 'involves' }],
    nodes: [rn('gear', 'Item', { setProps: { ...roleProps(d.gearRole), name: lit(d.gearName) } })],
    edges: [re('e_gear', 'm', 'gear', { label: 'targets', directed: true })],
    motivation: { drive: d.drive, toward: 'ref0' },
  })
}

/** GATED payoff: REQUIRES the typed gear (matches the `role:<gearRole>` Item, links `requires`).
 *  Fires only on runs where the provider ran — so the prep choice has a real, locked-out consequence. */
function payoff(d: {
  key: string
  title: string
  gearRole: string
  objective: string
  completion: string
  interaction: 'combat' | 'stealth' | 'skillcheck'
  /** The roll a stealth/skillcheck payoff turns on — a combat payoff needs none (the fight IS the
   *  play), but a stealth/skillcheck one is unplayable without a check to roll. */
  check?: { skill: string; difficulty: string }
}): BeatDescriptor {
  return beatModule({
    key: d.key,
    title: d.title,
    stage: 'falling',
    // Mandatory ⇒ uncapped + high weight: when the gear EXISTS the payoff reliably fires, so the
    // prep genuinely pays off. But it can only ever match when the gear is present (the `requires`
    // ref) — so on the runs that went in light it is simply unable to fire and stays locked out.
    // The optionality lives entirely on the PROVIDER side; once you've armed, the payoff is assured.
    mandatory: true,
    description:
      'The decisive payoff of the typed gear — only reachable when the optional prep beat was taken; otherwise this advantaged beat is absent from the quest.',
    step: {
      action: 'use-gear',
      objective: d.objective,
      completion: d.completion,
      interaction: d.interaction,
      ...(d.check ? { check: d.check } : {}),
    },
    refs: [{ label: 'Item', role: d.gearRole, edge: 'requires' }],
  })
}

export const typedGear: BeatDescriptor[] = [
  // --- hunt-gear: a weapon made for the quarry/prey (slay + hunt) ---
  provider({
    key: 'ri-arm-vs-quarry',
    title: 'Arm for the quarry',
    targetLabel: 'Foe',
    targetRole: 'quarry',
    gearRole: 'hunt-gear',
    gearName: 'a weapon honed to fell the quarry',
    objective: 'take the time to arm with a weapon suited to bringing this quarry down',
    completion: 'a weapon fit for the kill is in hand',
    drive: 'to meet a deadly foe with the one weapon that can end it',
    requires: ['ItemAcquisition'],
  }),
  provider({
    key: 'ri-arm-vs-prey',
    title: 'Arm for the hunt',
    targetLabel: 'Foe',
    targetRole: 'prey',
    gearRole: 'hunt-gear',
    gearName: 'a weapon honed for the hunt',
    objective: 'take the time to arm with a weapon suited to bringing this prey down',
    completion: 'a weapon fit for the kill is in hand',
    drive: 'to face the beast on your terms, not its own',
    requires: ['ItemAcquisition'],
  }),
  payoff({
    key: 'fa-honed-weapon-tells',
    title: 'The honed weapon tells',
    gearRole: 'hunt-gear',
    objective: 'bring the weapon you honed to bear at the decisive moment',
    completion: 'the right weapon makes the kill swift and clean — at far less cost than it would have been',
    interaction: 'combat',
  }),
  // --- heist-gear: specialist infiltration tools for the prize (heist) ---
  provider({
    key: 'ri-assemble-kit',
    title: 'Assemble the kit',
    targetLabel: 'Item',
    targetRole: 'prize',
    gearRole: 'heist-gear',
    gearName: 'a kit of specialist tools for the job',
    objective: 'take the time to assemble the specialist tools the job will demand',
    completion: 'a kit fit for locks and guards is packed and ready',
    drive: 'to go in equipped for every lock and watch between you and the prize',
    requires: ['ItemAcquisition'],
  }),
  payoff({
    key: 'fa-kit-earns-keep',
    title: 'The kit earns its keep',
    gearRole: 'heist-gear',
    objective: 'put the specialist kit to work where it counts',
    completion: 'the tools earn their keep — a barrier that would have cost you dearly opens quietly',
    interaction: 'stealth',
    check: { skill: 'larceny', difficulty: 'moderate' },
  }),
]
