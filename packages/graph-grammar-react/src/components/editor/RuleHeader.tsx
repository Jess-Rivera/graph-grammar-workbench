import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import type { Rule } from 'graph-grammar'
import { isExprRef, isGlobalRef } from 'graph-grammar'
import { useApp } from '../../AppContext.tsx'
import { ComboBox } from '../ComboBox.tsx'
import { ColorPicker } from '../ColorPicker.tsx'
import { LinkMenu } from './LinkMenu.tsx'
import { ValueOrGlobalInput, fromOffset, toOffset } from './ValueOrGlobalInput.tsx'
import { ExprReachContext } from './exprCheck.ts'

/** Max apps is read before any match, so only globals are in reach. */
const NO_NODES = { refs: [], allowThis: false }

const COLLAPSE_KEY = 'gg.ruleHeaderCollapsed'

const clamp01 = (n: number) => Math.max(0, Math.min(1, n))

/** Distinct group names already used across the grammar's rules. */
function existingGroups(rules: Rule[]): string[] {
  const set = new Set<string>()
  for (const r of rules) if (r.group) set.add(r.group)
  return [...set].sort((a, b) => a.localeCompare(b))
}

/**
 * Editable header for the active rule: name, colour, description, and the
 * run parameters (weight / probability / priority / max applications). Inputs
 * are uncontrolled (keyed by rule id at the call site) so editing the name
 * doesn't re-render the SVG on every keystroke; `touchRules()` propagates to
 * the rule list and match preview.
 */
export function RuleHeader({ rule }: { rule: Rule }) {
  const app = useApp()
  const touch = () => app.touchRules()
  // Local mirror so the dropdown updates immediately (touchRules doesn't
  // re-render this header). Keyed by rule id at the call site, so it resets
  // when a different rule is opened.
  const [group, setGroup] = useState(rule.group ?? '')
  const [color, setColor] = useState(rule.color ?? '#7b5dcd')
  // Same for the cap: it can switch between a number box and a global tag.
  const [maxApps, setMaxApps] = useState(rule.maxApplications)
  // Folded down to the name row; the choice sticks across rules and sessions.
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1')
  const toggle = () => {
    localStorage.setItem(COLLAPSE_KEY, collapsed ? '0' : '1')
    setCollapsed(!collapsed)
  }

  return (
    <div className={collapsed ? 'rule-header collapsed' : 'rule-header'}>
      <div className="rh-top">
        <button
          className="icon-btn rh-fold"
          title={collapsed ? 'Show description, group and run settings' : 'Fold down to the rule name'}
          onClick={toggle}
        >
          {collapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
        </button>
        <input
          className="rule-name-input"
          defaultValue={rule.name}
          placeholder="Rule name"
          onChange={(e) => {
            rule.name = e.target.value
            touch()
          }}
        />
        <ColorPicker
          className="rh-color"
          value={color}
          title="Rule colour"
          onChange={(hex) => {
            rule.color = hex
            setColor(hex)
            touch()
          }}
        />
        <LinkMenu rule={rule} />
      </div>
      {!collapsed && (
        <>
          <textarea
            className="rule-desc-input"
            rows={1}
            defaultValue={rule.description ?? ''}
            placeholder="Description , what does this rule do?"
            onChange={(e) => {
              rule.description = e.target.value
            }}
          />
          <label className="field inline rh-group">
            <span className="field-label">Group</span>
            <ComboBox
              className="rule-group-input"
              value={group}
              options={existingGroups(app.grammar.rules)}
              allowEmpty
              emptyLabel="(no group)"
              createLabel="Create new group…"
              placeholder="New group (Branches/Grow for a sub-folder)…"
              onChange={(v) => {
                setGroup(v)
                rule.group = v || undefined
                touch()
              }}
            />
          </label>
          <div className="rh-params">
            <label className="rh-param">
              <span>weight</span>
              <input
                type="number"
                step={0.1}
                defaultValue={rule.weight}
                title="Selection bias in random strategy"
                onChange={(e) => {
                  rule.weight = Number(e.target.value) || 0
                  touch()
                }}
              />
            </label>
            <label className="rh-param">
              <span>prob</span>
              <input
                type="number"
                step={0.05}
                min={0}
                max={1}
                defaultValue={rule.probability}
                title="Chance a found match is applied (0–1)"
                onChange={(e) => {
                  rule.probability = clamp01(Number(e.target.value))
                  touch()
                }}
              />
            </label>
            <label className="rh-param">
              <span>priority</span>
              <input
                type="number"
                defaultValue={rule.priority}
                title="Higher fires first in priority strategy"
                onChange={(e) => {
                  rule.priority = Number(e.target.value) || 0
                  touch()
                }}
              />
            </label>
            <label
              className="rh-param"
              title="Cap on firings per run: a number, a ◆ global or an = expression over globals (0 = unlimited)"
            >
              <span>max apps</span>
              <ExprReachContext.Provider value={NO_NODES}>
                <ValueOrGlobalInput
                  numeric
                  offset={false}
                  placeholder="0"
                  value={fromOffset(maxApps)}
                  onChange={(v) => {
                    const next = isGlobalRef(v) || isExprRef(v) ? toOffset(v)! : Math.max(0, Number(v) || 0)
                    rule.maxApplications = next
                    setMaxApps(next)
                    touch()
                  }}
                />
              </ExprReachContext.Provider>
            </label>
          </div>
        </>
      )}
    </div>
  )
}
