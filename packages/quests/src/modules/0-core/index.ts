import { type CoreDescriptor } from './core.ts'
import rescue from './rescue.ts'
import fetch from './fetch.ts'
import slay from './slay.ts'
import investigate from './investigate.ts'
import defend from './defend.ts'
import escort from './escort.ts'
import escape from './escape.ts'
import heist from './heist.ts'
import survive from './survive.ts'
import hunt from './hunt.ts'
import explore from './explore.ts'
import negotiate from './negotiate.ts'
import compete from './compete.ts'
import provision from './provision.ts'

// ============================================================================
// CORE layer — goal archetypes (one per fundamental quest objective).
//
// One archetype per file (rescue.ts, fetch.ts, …), all built from the shared
// core() factory in ./core.ts; this barrel just lists them. Each core fires once
// to SEED the world (a Giver that `gives` the opening step, the start Location,
// and the goal `target` entity) and lay the bare stage spine. The
// narrative-technique layers reify the stages with atomic beats; the climax GOAL
// beats (4-climax) match this core's seeded target. A bare core alone still yields
// a valid Start→…→End quest with a giver and a target (stages collapse to generic
// transitions). Archetypes are drawn from the Big List of RPG Plots.
// ============================================================================

export type { CoreDescriptor }

export const modules: CoreDescriptor[] = [
  rescue,
  fetch,
  slay,
  investigate,
  defend,
  escort,
  escape,
  heist,
  survive,
  hunt,
  explore,
  negotiate,
  compete,
  provision,
]
