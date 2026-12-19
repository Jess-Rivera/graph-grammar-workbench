import { useState } from 'react'
import { Plus, RotateCcw, X } from 'lucide-react'
import { useAppEvent } from '../../AppContext.tsx'
import { CollapsibleGroup } from '../Collapsible.tsx'
import { LAYOUTS, normAngle } from '../../layout/index.ts'
import { AngleDial } from './AngleDial.tsx'
import { FORCE_BOUNDS, defaultSettings } from '../../settings.ts'
import type { AppState } from '../../state.ts'

/** Every label a pull could target: the start graph, the graph on screen, and
 *  every rule's LHS / RHS (so a label like Gym that only appears at the end of
 *  a run can be set up before it exists). */
function pullableLabels(app: AppState): string[] {
  const set = new Set<string>()
  for (const n of app.grammar.start.nodes) set.add(n.label)
  for (const [label, bucket] of app.engine.index.byLabel) if (bucket.size) set.add(label)
  for (const r of app.grammar.rules) {
    for (const n of r.lhs.nodes) set.add(n.label)
    for (const n of r.rhs.nodes) set.add(n.label)
  }
  for (const label of Object.keys(app.settings.labelPulls)) set.add(label)
  set.delete('')
  return [...set].sort((a, b) => a.localeCompare(b))
}

/**
 * Layout settings: pick the engine and, for the force simulation, tune how the
 * graph spreads. Repulsion is the headline knob — bump it up to pull a dense
 * diagram apart. The values are part of the persisted, serialisable workbench
 * settings (see {@link AppState.setSettings}).
 *
 * Tucked into a collapsible group (collapsed by default) so these
 * occasionally-tuned knobs don't crowd the main run controls.
 */
export function LayoutSettings() {
  const app = useAppEvent('settings', 'graph', 'grammar')
  const [collapsed, setCollapsed] = useState(true)
  const s = app.settings
  const force = s.force
  const isForce = s.layout === 'force'

  // Repulsion is shown as a positive magnitude (the d3 charge is negative), so a
  // larger slider value = more spread, which reads naturally.
  const repulsion = -force.charge
  const repMin = -FORCE_BOUNDS.charge.max // 0
  const repMax = -FORCE_BOUNDS.charge.min // 3000

  const def = defaultSettings()
  const atDefaults =
    s.layout === def.layout &&
    force.charge === def.force.charge &&
    force.linkDistance === def.force.linkDistance &&
    force.collideRadius === def.force.collideRadius &&
    force.pull === def.force.pull &&
    Object.keys(s.labelPulls).length === 0

  const pulls = s.labelPulls
  const labels = pullableLabels(app)
  const unpulled = labels.filter((l) => !(l in pulls))
  const setPull = (label: string, deg: number) => app.setSettings({ labelPulls: { ...pulls, [label]: deg } })
  const removePull = (label: string) => {
    const next = { ...pulls }
    delete next[label]
    app.setSettings({ labelPulls: next })
  }
  // Swap which label a row pulls, keeping its row position and angle.
  const relabelPull = (from: string, to: string) => {
    const next: typeof pulls = {}
    for (const [l, d] of Object.entries(pulls)) next[l === from ? to : l] = d
    app.setSettings({ labelPulls: next })
  }

  return (
    <section className="panel-section">
      <CollapsibleGroup
        title="Layout"
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
        right={
          <button
            className="ghost small"
            title="Reset layout & force settings to defaults"
            disabled={atDefaults}
            onClick={() => app.setSettings({ layout: def.layout, force: def.force, labelPulls: {} })}
          >
            <RotateCcw size={12} /> Reset
          </button>
        }
      >
        <div className="settings-body">
          <label className="field">
            <span className="field-label">Engine</span>
            <select value={s.layout} onChange={(e) => app.setSettings({ layout: e.target.value as typeof s.layout })}>
              {LAYOUTS.map((l) => (
                <option key={l.kind} value={l.kind}>
                  {l.label} — {l.blurb}
                </option>
              ))}
            </select>
          </label>

          {/* Force knobs only bite when the force engine is active; show them disabled
              otherwise so the panel doesn't jump around when switching engines. */}
          <fieldset
            className="force-knobs"
            disabled={!isForce}
            title={isForce ? undefined : 'Force settings apply to the Force layout'}
          >
            <label className="field">
              <span className="field-label">
                Repulsion <span className="field-value">{repulsion}</span>
              </span>
              <input
                type="range"
                min={repMin}
                max={repMax}
                step={10}
                value={repulsion}
                title="How hard nodes push each other apart. Raise it to spread out a dense graph."
                onChange={(e) => app.setSettings({ force: { ...force, charge: -Number(e.target.value) } })}
              />
            </label>

            <label className="field">
              <span className="field-label">
                Link distance <span className="field-value">{force.linkDistance}</span>
              </span>
              <input
                type="range"
                min={FORCE_BOUNDS.linkDistance.min}
                max={FORCE_BOUNDS.linkDistance.max}
                step={5}
                value={force.linkDistance}
                title="Target spring length between connected nodes."
                onChange={(e) => app.setSettings({ force: { ...force, linkDistance: Number(e.target.value) } })}
              />
            </label>

            <label className="field">
              <span className="field-label">
                Collision radius <span className="field-value">{force.collideRadius}</span>
              </span>
              <input
                type="range"
                min={FORCE_BOUNDS.collideRadius.min}
                max={FORCE_BOUNDS.collideRadius.max}
                step={1}
                value={force.collideRadius}
                title="Keep node bodies at least this far apart (0 = off)."
                onChange={(e) => app.setSettings({ force: { ...force, collideRadius: Number(e.target.value) } })}
              />
            </label>

            <div className="field">
              <span className="field-label">
                Label pulls <span className="field-value">{force.pull}</span>
              </span>
              <input
                type="range"
                min={FORCE_BOUNDS.pull.min}
                max={FORCE_BOUNDS.pull.max}
                step={1}
                value={force.pull}
                title="How hard each pulled label drifts along its angle."
                onChange={(e) => app.setSettings({ force: { ...force, pull: Number(e.target.value) } })}
              />
              {Object.entries(pulls).map(([label, deg]) => (
                <div className="pull-row" key={label}>
                  <select value={label} title="Label to pull" onChange={(e) => relabelPull(label, e.target.value)}>
                    {[label, ...unpulled].map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                  <AngleDial
                    value={deg}
                    title={`${label}: drag to aim the pull (0° right, 90° up; Shift snaps to 15°)`}
                    onChange={(d) => setPull(label, d)}
                  />
                  <input
                    className="pull-deg"
                    type="number"
                    step={15}
                    value={deg}
                    title="Pull angle in degrees (0 right, 90 up, 180 left, 270 down)"
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      if (Number.isFinite(v)) setPull(label, normAngle(Math.round(v)))
                    }}
                  />
                  <button className="ghost small" title="Remove this pull" onClick={() => removePull(label)}>
                    <X size={12} />
                  </button>
                </div>
              ))}
              <button
                className="ghost small"
                disabled={unpulled.length === 0}
                title="Pull every node of a label in one direction"
                onClick={() => setPull(unpulled[0], 180)}
              >
                <Plus size={12} /> Pull a label
              </button>
            </div>
          </fieldset>
        </div>
      </CollapsibleGroup>
    </section>
  )
}
