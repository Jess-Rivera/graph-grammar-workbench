import type { Grammar } from 'graph-grammar'

// ============================================================================
// Modular quest grammar — module descriptor.
//
// A quest grammar is NOT one monolith. It is assembled at generation time from:
//   • exactly one CORE module (supplies the start axiom + the quest's spine), and
//   • any number of COMPLICATION modules (capability-gated; splice extra structure
//     onto the spine's open insertion points).
// Which complication modules are available is gated by the target game's
// CAPABILITIES (see `requires`) — `modulesFor(caps)` does that filtering.
// ============================================================================

// Canonical capability vocabulary (reconciled — see analysis). A module lists
// only what it NEEDS; a module that involves no combat simply omits 'Combat',
// and the consumer (modulesFor(caps)) gates on it. That IS the per-module
// manifest. The always-on substrate (Dialogue/Travel/ItemAcquisition/
// BranchingChoice) is assumed present in any game.
export type Capability =
  | 'Combat'
  | 'Stealth'
  | 'Theft'
  | 'Lockpicking'
  | 'Speech' // a social / persuasion skill gate (was SkillCheck-Speech)
  | 'SkillCheck' // any non-speech stat/skill gate (was SkillCheck-Science/Medicine/Other)
  | 'Investigation' // gathering clues / deduction
  | 'Survival' // enduring the environment, foraging
  | 'Dialogue'
  | 'Travel'
  | 'Device'
  | 'Escort'
  | 'Faction' // faction reputation / standing (was FactionReputation)
  | 'ItemAcquisition'
  | 'BranchingChoice'
  | 'Crafting'

export interface QuestModule {
  key: string
  kind: 'core' | 'complication'
  title: string
  /**
   * Capabilities the target system must support for this module to load.
   * Empty = always-on substrate (Dialogue/Travel/ItemAcquisition/BranchingChoice),
   * assumed present in any game.
   */
  requires: Capability[]
  /** The engine grammar this module contributes. Core: real start axiom. Complication: rules only (empty start). */
  grammar: Grammar
}
