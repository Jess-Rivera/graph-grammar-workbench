import { core } from './core.ts'

// PROVISION — a GAMEPLAY archetype (not a role-play one): fulfil a material order through a
// QUANTIFIED, MULTI-STEP production chain. The patron needs a finished good; the party must gather
// a raw resource (in quantity), refine it, craft the product, and deliver it. The goal target is
// the ORDER itself (role:'commission') — the finished product does NOT exist until it is crafted,
// so the deliver-climax (which matches role:'product') simply cannot fire until the provision-chain
// layer has run gather → refine → craft and stamped the order `product`. That role-stamping is what
// enforces the whole chain before the quest can complete — the mechanic, expressed as graph state.
export default core({
  key: 'provision',
  title: 'Provision',
  pattern: 'provision',
  target: { label: 'Item', role: 'commission' },
  description:
    'Provision archetype: fulfil a material order — gather a raw resource in quantity, refine it, craft the finished product, and deliver it to the patron who ordered it.',
  // A domestic production job runs LEAN — making bread (or a blade, or a draught) is not a quest
  // about faction politics or a long road, so the complication floor is dropped to near nothing.
  // The body is the craft chain; at most one light, on-topic setback, not the default ≥3.
  control: { minComplications: 0, maxComplications: 1 },
})
