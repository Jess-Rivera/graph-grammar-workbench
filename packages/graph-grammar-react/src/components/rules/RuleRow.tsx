import type { Rule } from 'graph-grammar'
import { GripVertical, Copy, X, Lock, AlertTriangle } from 'lucide-react'
import { globalProblems } from '../../globalRefs.ts'
import { findLeftovers } from '../../leftovers.ts'
import { ruleExprProblems } from '../../ruleExprs.ts'
import { ruleTextProblemLines } from '../../ruleText.ts'
import { useApp } from '../../AppContext.tsx'
import { labelColor } from '../../colors.ts'
import { linkedWith, toRoman } from '../../links.ts'
import { rule as makeRule } from 'graph-grammar'

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="meta-chip">{children}</span>
}

/** Drag-to-reorder wiring, supplied by the parent list and bound to this row. */
export interface RuleDnd {
  dragging: boolean
  over: boolean
  onStart: () => void
  onOver: () => void
  onLeave: () => void
  onDrop: () => void
  onEnd: () => void
}

export function RuleRow({
  rule,
  count,
  cap,
  active,
  open,
  blocked,
  dnd,
}: {
  rule: Rule
  count: number
  cap: number
  active: boolean
  /** On the canvas, though not the active card. */
  open?: boolean
  blocked?: boolean
  dnd?: RuleDnd
}) {
  const app = useApp()
  const last = app.lastStep?.ruleId === rule.id ? app.lastStep : null
  const badge = count >= cap ? `${cap}+` : String(count)
  const problems = globalProblems(rule, app.grammar.globals)
  const leftovers = findLeftovers(rule)
  const exprIssues = [...ruleTextProblemLines(rule, app.globals), ...ruleExprProblems(rule, null)]

  const duplicate = () => {
    const copy = structuredClone(rule)
    copy.id = makeRule({ name: '', lhs: { nodes: [], edges: [] }, rhs: { nodes: [], edges: [] } }).id
    copy.name = rule.name + ' (copy)'
    app.addRule(copy)
  }

  return (
    <div
      className={
        'rule-row' +
        (active ? ' active' : '') +
        (open && !active ? ' open' : '') +
        (last ? (last.done ? ' last-done' : last.applied ? ' last-fired' : ' last-skipped') : '') +
        (dnd?.dragging ? ' dragging' : '') +
        (dnd?.over ? ' drag-over' : '')
      }
      onClick={(e) => {
        // Ctrl+click adds the rule to the canvas (or takes it off again)
        if (!(e.ctrlKey || e.metaKey)) return app.selectRule(rule.id)
        if (app.openRules.some((r) => r.id === rule.id)) {
          if (app.openRules.length > 1) app.closeRule(rule.id)
        } else app.openRule(rule.id)
      }}
      draggable={!!dnd}
      onDragStart={
        dnd
          ? (e) => {
              dnd.onStart()
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData('text/plain', rule.id)
            }
          : undefined
      }
      onDragOver={
        dnd
          ? (e) => {
              e.preventDefault()
              e.dataTransfer.dropEffect = 'move'
              dnd.onOver()
            }
          : undefined
      }
      onDragLeave={dnd ? () => dnd.onLeave() : undefined}
      onDrop={
        dnd
          ? (e) => {
              e.preventDefault()
              dnd.onDrop()
            }
          : undefined
      }
      onDragEnd={dnd ? () => dnd.onEnd() : undefined}
    >
      <div className="rule-row-top">
        <input
          type="checkbox"
          checked={rule.enabled}
          title="Enable/disable in runs"
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            rule.enabled = e.target.checked
            app.touchRules()
          }}
        />
        <span
          className={'match-badge' + (blocked ? ' blocked' : count > 0 ? ' has' : '')}
          title={blocked ? `${count} matches, but blocked , firing would exceed Max nodes` : `${count} current matches`}
        >
          {blocked ? (
            <>
              {badge} <Lock size={11} />
            </>
          ) : (
            badge
          )}
        </span>
        <div className="rule-main">
          <div className="rule-name-row">
            <span className="rule-swatch" style={{ background: rule.color || labelColor(rule.name) }} />
            {last && (
              <span
                className="last-chip"
                title={
                  last.done
                    ? 'This was the last rule to fire; no rule has a match now'
                    : last.applied
                      ? 'This rule fired on the last step'
                      : 'Picked on the last step, but skipped by its probability'
                }
              >
                {last.done ? '■ Rules Complete' : last.applied ? '▶ just fired' : '▶ skipped'}
              </span>
            )}
            <span className="rule-name" title={rule.description || rule.name}>
              {rule.name}
            </span>
            {rule.link !== undefined && (
              <span
                className="link-chip"
                title={`Linked (${toRoman(rule.link)}) with: ${linkedWith(app.grammar, rule)
                  .map((r) => r.name)
                  .join(', ')}`}
              >
                {toRoman(rule.link)}
              </span>
            )}
          </div>
          <div className="rule-meta">
            <span className="meta-chip" title="LHS → RHS (nodes/edges)">
              {rule.lhs.nodes.length}n/{rule.lhs.edges.length}e → {rule.rhs.nodes.length}n/{rule.rhs.edges.length}e
            </span>
            {rule.probability < 1 && <Chip>p={rule.probability}</Chip>}
            {rule.weight !== 1 && <Chip>w={rule.weight}</Chip>}
            {rule.priority !== 0 && <Chip>pri {rule.priority}</Chip>}
            {problems.length > 0 && (
              <span className="meta-chip warn" title={problems.join('\n')}>
                <AlertTriangle size={10} /> global
              </span>
            )}
            {exprIssues.length > 0 && (
              <span className="meta-chip warn" title={exprIssues.join('\n')}>
                <AlertTriangle size={10} /> text
              </span>
            )}
            {leftovers.length > 0 && (
              <span
                className="meta-chip leftover"
                title={[
                  'Leftovers the engine ignores (open the rule and click empty canvas to remove them):',
                  ...leftovers.map((l) => l.text),
                ].join('\n')}
              >
                {leftovers.length} leftover{leftovers.length > 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="rule-controls">
        <span className="drag-handle" title="Drag to reorder" aria-hidden>
          <GripVertical size={15} />
        </span>
        <button
          className="icon-btn"
          title="Duplicate"
          onClick={(e) => {
            e.stopPropagation()
            duplicate()
          }}
        >
          <Copy size={14} />
        </button>
        <button
          className="icon-btn"
          title="Delete"
          onClick={(e) => {
            e.stopPropagation()
            if (confirm(`Delete rule “${rule.name}”?`)) app.removeRule(rule.id)
          }}
        >
          <X size={15} />
        </button>
      </div>
    </div>
  )
}
