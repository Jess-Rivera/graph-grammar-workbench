import { useLayoutEffect, useRef } from 'react'
import type { PatternGraph, Rule } from 'graph-grammar'
import { EXPR_FUNCTIONS, parseScript } from 'graph-grammar'
import { useApp } from '../../AppContext.tsx'
import { ruleNames, ruleTextProblems, type NameInfo } from '../../ruleText.ts'
import { CodeBox, type Suggest, type Suggestion } from './CodeBox.tsx'
import { isNac, nacIndex, type PanelId } from './model.ts'

// ============================================================================
// The text box under each canvas panel. Under the LHS: checks, one per line,
// all must be true. Under the RHS: changes, in before: and on: sections.
// Under each NAC: that NAC's checks. The canvas places the box in a
// foreignObject, so it pans and zooms with the panels; the box reports its
// height so the NAC row can move down as it grows.
// ============================================================================

const CHECK_WORDS = ['and', 'or', 'not', 'in', 'true', 'false']
const CHANGE_WORDS = [...CHECK_WORDS, 'remove', 'before:', 'on:', 'priority =', 'grid(']

function nameHint(n: NameInfo): string {
  if (n.where === 'new') return `${n.label}, made by this rule`
  if (n.where === 'nac') return `${n.label}, NAC ${(n.nac ?? 0) + 1}`
  if (n.fate && !n.fate.kept) return `${n.label}, deleted by this rule`
  return n.fate && n.fate.kept && n.fate.becomes ? `${n.label} → ${n.fate.becomes}` : n.label
}

/** Prop keys seen on nodes with these labels: in the live map, the start graph, and every rule's writes. */
function useKeysByLabel(): (labels: string[]) => string[] {
  const app = useApp()
  return (labels) => {
    const want = new Set(labels)
    const keys = new Set<string>()
    const add = (n: { label: string; props: object }) => {
      if (want.has(n.label)) Object.keys(n.props).forEach((k) => keys.add(k))
    }
    for (const n of app.engine.index.nodes.values()) add(n)
    for (const n of app.grammar.start.nodes) add(n)
    for (const r of app.grammar.rules) {
      const byName = new Map(ruleNames(r).map((x) => [x.name, x]))
      for (const st of parseScript(r.script).on) {
        if (st.kind === 'copy' || st.kind === 'jump' || st.kind === 'grid' || st.target.kind !== 'prop') continue
        const info = byName.get(st.target.ref)
        if (info && (want.has(info.label) || (info.fate?.kept && info.fate.becomes && want.has(info.fate.becomes))))
          keys.add(st.target.key)
      }
    }
    return [...keys].sort()
  }
}

let measureCtx: CanvasRenderingContext2D | null = null

/** The width a box needs so its longest line shows without scrolling. */
function neededWidth(box: HTMLElement): number {
  const ta = box.querySelector('textarea')
  if (!ta) return 0
  measureCtx ??= document.createElement('canvas').getContext('2d')
  if (!measureCtx) return 0
  const cs = getComputedStyle(ta)
  measureCtx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
  let widest = 0
  for (const line of ta.value.split('\n')) {
    widest = Math.max(widest, measureCtx.measureText(line.replace(/\t/g, '  ')).width)
  }
  // the textarea's left edge inside the box, its padding, the box's padding, a little room
  const ta0 = ta.getBoundingClientRect().left - box.getBoundingClientRect().left
  const scale = box.getBoundingClientRect().width / box.offsetWidth || 1
  return Math.ceil(ta0 / scale + widest + 16 + 12 + 24)
}

function NamesLine({ names }: { names: NameInfo[] }) {
  if (!names.length) return <div className="rt-names">No nodes yet.</div>
  return (
    <div className="rt-names">
      {names.map((n) => (
        <span key={n.name} className={'rt-name' + (n.fate && !n.fate.kept ? ' gone' : '')} title={nameHint(n)}>
          {n.name}
          {n.where === 'new' && <span className="rt-note"> new</span>}
          {n.fate?.kept && n.fate.becomes && <span className="rt-note"> → {n.fate.becomes}</span>}
          {n.fate && !n.fate.kept && <span className="rt-note"> deleted</span>}
        </span>
      ))}
    </div>
  )
}

export function RuleTextBox({
  rule,
  panel,
  commit,
  onSize,
}: {
  rule: Rule
  panel: PanelId
  commit: () => void
  onSize: (size: { h: number; need: number }) => void
}) {
  const app = useApp()
  const keysFor = useKeysByLabel()
  const root = useRef<HTMLDivElement>(null)

  // Report the height (layout px, unaffected by zoom) and the width the
  // longest line needs, so the panel above can widen to fit it.
  const report = () => {
    const el = root.current
    if (!el) return
    onSize({ h: el.offsetHeight, need: neededWidth(el) })
  }
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const ro = new ResizeObserver(report)
    ro.observe(el)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // the text changes the needed width without changing the box's size
  useLayoutEffect(report)

  const names = ruleNames(rule)
  const problems = ruleTextProblems(rule, app.globals)
  const globals = app.globals.map((g) => g.name)

  const makeSuggest =
    (inReach: NameInfo[], words: string[], locals: () => string[]): Suggest =>
    ({ ref }) => {
      if (ref !== null) {
        const info = inReach.find((n) => n.name === ref)
        if (!info) return []
        const labels = [info.label, ...(info.fate?.kept && info.fate.becomes ? [info.fate.becomes] : [])]
        return keysFor(labels).map((k) => ({ text: k, hint: 'prop' }))
      }
      return [
        ...inReach.map((n) => ({ text: n.name, hint: nameHint(n) })),
        ...locals().map((l) => ({ text: l, hint: 'before: value' })),
        ...globals.map((g) => ({ text: g, hint: 'global' })),
        ...Object.keys(EXPR_FUNCTIONS).map((f) => ({ text: `${f}()`, hint: EXPR_FUNCTIONS[f].help })),
        ...words.map((w) => ({ text: w })),
      ] as Suggestion[]
    }

  const setChecks = (p: PatternGraph, v: string) => {
    if (v.trim() === '') delete p.checks
    else p.checks = v
    commit()
  }

  // Keep typing, clicks and drags inside the box away from the canvas
  // (Backspace would delete the selected node, a drag would pan).
  const stop = (e: React.SyntheticEvent) => e.stopPropagation()
  const shell = (title: string, sub: string, inReach: NameInfo[], box: React.ReactNode) => (
    <div
      ref={root}
      className="rule-text-box"
      onPointerDown={stop}
      onPointerUp={stop}
      onPointerMove={stop}
      onDoubleClick={stop}
      onContextMenu={stop}
      onKeyDown={stop}
    >
      <div className="rt-title">
        {title} <span className="rt-sub">{sub}</span>
      </div>
      <NamesLine names={inReach} />
      {box}
    </div>
  )

  if (panel === 'rhs') {
    const inReach = names.filter((n) => n.where !== 'nac')
    return shell(
      'Changes',
      'before: reads the map first · on: runs top to bottom',
      inReach,
      <CodeBox
        value={rule.script ?? ''}
        onChange={(v) => {
          if (v.trim() === '') delete rule.script
          else rule.script = v
          commit()
        }}
        suggest={makeSuggest(inReach, CHANGE_WORDS, () => parseScript(rule.script).before.map((b) => b.name))}
        problems={problems.rhs}
        placeholder={['e.g.', 'on:', '  nPath1.npathBranchCount++', '  branch1.rootPos = nPath1.npathPos'].join('\n')}
      />,
    )
  }
  if (isNac(panel)) {
    const i = nacIndex(panel)
    const nac = rule.nac?.[i]
    if (!nac) return null
    const inReach = names.filter((n) => n.where === 'nac' && n.nac === i)
    return shell(
      'Checks',
      'this NAC blocks the rule only when these hold too',
      inReach,
      <CodeBox
        value={nac.checks ?? ''}
        onChange={(v) => setChecks(nac, v)}
        suggest={makeSuggest(inReach, CHECK_WORDS, () => [])}
        problems={problems.nac[i] ?? []}
        minRows={2}
      />,
    )
  }
  const inReach = names.filter((n) => n.where === 'lhs')
  return shell(
    'Checks',
    'one per line, all must be true',
    inReach,
    <CodeBox
      value={rule.lhs.checks ?? ''}
      onChange={(v) => setChecks(rule.lhs, v)}
      suggest={makeSuggest(inReach, CHECK_WORDS, () => [])}
      problems={problems.lhs}
      placeholder={[
        'e.g.',
        'nPath1.npathBranchCount < npathBranchMax',
        '1 < abs(branchDead1.rootPos - branchDead2.rootPos) <= 4',
      ].join('\n')}
    />,
  )
}
