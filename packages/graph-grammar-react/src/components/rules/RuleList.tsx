import { useState } from 'react'
import { Plus, GripVertical, FolderPlus, Pencil, X } from 'lucide-react'
import { useAppEvent } from '../../AppContext.tsx'
import { rule as makeRule, type Rule } from 'graph-grammar'
import { RuleRow } from './RuleRow.tsx'
import { CollapsibleGroup } from '../Collapsible.tsx'
import { baseName, folderPaths, normPath } from '../../folders.ts'

const CAP = 200

/** A folder in the rule list: `kids` are its sub-folders and `own` the rules
 *  that sit directly in it. */
interface Folder {
  path: string
  name: string
  kids: Folder[]
  own: Rule[]
}

/** Sidebar list of rules with live match-count badges, reordering, and folders
 *  that can hold rules and other folders. Drag a rule or a folder onto a folder
 *  to put it inside; drop on "Ungrouped" to take it out. */
export function RuleList() {
  const app = useAppEvent('rules', 'selectRule', 'graph')
  const counts = app.engine.matchCounts(CAP)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [dragFolder, setDragFolder] = useState<string | null>(null)
  const [overFolder, setOverFolder] = useState<string | null>(null)
  const [dragRule, setDragRule] = useState<string | null>(null)
  const [overRule, setOverRule] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [draft, setDraft] = useState('')

  const dropRule = (targetId: string) => {
    if (dragRule && dragRule !== targetId) app.reorderRules(dragRule, targetId)
    setDragRule(null)
    setOverRule(null)
  }

  /** Make a rule; with a folder path it is made inside that folder (opened if collapsed). */
  const newRule = (group = '') => {
    if (group) setCollapsed((c) => (c.has(group) ? new Set([...c].filter((p) => p !== group)) : c))
    app.addRule(
      makeRule({
        name: `Rule ${app.grammar.rules.length + 1}`,
        ...(group ? { group } : {}),
        lhs: { nodes: [], edges: [] },
        rhs: { nodes: [], edges: [] },
      }),
    )
  }

  /** Make a folder inside `parent` and open its name for typing. */
  const newFolder = (parent: string) => {
    const taken = new Set(folderPaths(app.grammar))
    let name = 'New folder'
    for (let i = 2; taken.has(parent ? `${parent}/${name}` : name); i++) name = `New folder ${i}`
    const path = app.addFolder(parent, name)
    if (!path) return
    if (parent) setCollapsed((c) => (c.has(parent) ? new Set([...c].filter((p) => p !== parent)) : c))
    setRenaming(path)
    setDraft(name)
  }

  const finishRename = (path: string) => {
    if (renaming !== path) return
    setRenaming(null)
    app.renameFolder(path, draft)
  }

  const renderRow = (r: Rule) => {
    const count = counts[r.id] ?? 0
    return (
      <RuleRow
        key={r.id}
        rule={r}
        count={count}
        cap={CAP}
        blocked={count > 0 && app.engine.isBlockedByNodeCap(r)}
        active={r.id === app.activeRuleId}
        open={app.openRuleIds.includes(r.id)}
        dnd={{
          dragging: dragRule === r.id,
          over: overRule === r.id,
          onStart: () => setDragRule(r.id),
          onOver: () => setOverRule((o) => (o === r.id ? o : r.id)),
          onLeave: () => setOverRule((o) => (o === r.id ? null : o)),
          onDrop: () => dropRule(r.id),
          onEnd: () => {
            setDragRule(null)
            setOverRule(null)
          },
        }}
      />
    )
  }

  const rules = app.grammar.rules
  const paths = folderPaths(app.grammar)

  // Build the tree: every folder path, then each rule into the folder it names.
  const roots: Folder[] = []
  const byPath = new Map<string, Folder>()
  const ensure = (path: string): Folder => {
    let f = byPath.get(path)
    if (f) return f
    f = { path, name: baseName(path), kids: [], own: [] }
    byPath.set(path, f)
    const cut = path.lastIndexOf('/')
    ;(cut < 0 ? roots : ensure(path.slice(0, cut)).kids).push(f)
    return f
  }
  for (const p of paths) ensure(p)
  const loose: Rule[] = []
  for (const r of rules) {
    const p = normPath(r.group)
    if (p) ensure(p).own.push(r)
    else loose.push(r)
  }
  const within = (f: Folder): Rule[] => [...f.own, ...f.kids.flatMap(within)]

  const toggle = (path: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      next.has(path) ? next.delete(path) : next.add(path)
      return next
    })

  const setGroupEnabled = (group: Rule[], enabled: boolean) => {
    for (const r of group) r.enabled = enabled
    app.touchRules()
  }

  /** Something was dropped on a folder ('' = Ungrouped): a rule goes in, a folder nests. */
  const dropOn = (path: string) => {
    if (dragRule) app.moveRuleToFolder(dragRule, path)
    else if (dragFolder) app.moveFolder(dragFolder, path)
    setDragRule(null)
    setDragFolder(null)
    setOverFolder(null)
  }

  const dropProps = (path: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!dragRule && !dragFolder) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      if (overFolder !== path) setOverFolder(path)
    },
    onDragLeave: () => setOverFolder((k) => (k === path ? null : k)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      dropOn(path)
    },
  })

  const renderFolder = (f: Folder): React.ReactNode => {
    const group = within(f)
    const allOn = group.length > 0 && group.every((r) => r.enabled)
    const someOn = group.some((r) => r.enabled)
    // Live matches across the folder's rules, so a collapsed folder still shows how
    // "hot" it is. Per-rule counts are capped at CAP, so flag the sum with "+".
    const matches = group.reduce((s, r) => s + (counts[r.id] ?? 0), 0)
    const capped = group.some((r) => (counts[r.id] ?? 0) >= CAP)
    const editing = renaming === f.path
    return (
      <CollapsibleGroup
        key={f.path}
        title={
          editing ? (
            <input
              className="folder-name-input"
              autoFocus
              value={draft}
              onFocus={(e) => e.target.select()}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => finishRename(f.path)}
              onKeyDown={(e) => {
                e.stopPropagation()
                if (e.key === 'Enter') finishRename(f.path)
                if (e.key === 'Escape') setRenaming(null)
              }}
            />
          ) : (
            f.name
          )
        }
        collapsed={collapsed.has(f.path)}
        onToggle={() => toggle(f.path)}
        className={(dragFolder === f.path ? 'dragging' : '') + (overFolder === f.path ? ' drag-over' : '')}
        handle={
          <span className="drag-handle" title="Drag onto another folder to nest it" aria-hidden>
            <GripVertical size={14} />
          </span>
        }
        headProps={{
          draggable: !editing,
          onDragStart: (e) => {
            setDragFolder(f.path)
            e.dataTransfer.effectAllowed = 'move'
            e.dataTransfer.setData('text/plain', f.path)
          },
          onDragEnd: () => {
            setDragFolder(null)
            setOverFolder(null)
          },
          onDoubleClick: () => {
            setRenaming(f.path)
            setDraft(f.name)
          },
          ...dropProps(f.path),
        }}
        right={
          <>
            <span
              className={'match-badge' + (matches > 0 ? ' has' : '')}
              title={`${matches} current matches across this folder`}
            >
              {capped ? `${matches}+` : matches}
            </span>
            <span className="group-count" title={`${group.length} rules`}>
              {group.length}
            </span>
            <button
              className="icon-btn folder-act"
              title="New folder inside"
              onClick={(e) => {
                e.stopPropagation()
                newFolder(f.path)
              }}
            >
              <FolderPlus size={12} />
            </button>
            <button
              className="icon-btn folder-act"
              title="New rule in this folder"
              onClick={(e) => {
                e.stopPropagation()
                newRule(f.path)
              }}
            >
              <Plus size={12} />
            </button>
            <button
              className="icon-btn folder-act"
              title="Rename folder"
              onClick={(e) => {
                e.stopPropagation()
                setRenaming(f.path)
                setDraft(f.name)
              }}
            >
              <Pencil size={12} />
            </button>
            <button
              className="icon-btn folder-act"
              title="Delete folder (what is inside moves up one level)"
              onClick={(e) => {
                e.stopPropagation()
                app.deleteFolder(f.path)
              }}
            >
              <X size={12} />
            </button>
            <input
              type="checkbox"
              className="group-enable"
              title={allOn ? 'Disable all in folder' : 'Enable all in folder'}
              checked={allOn}
              ref={(el) => {
                if (el) el.indeterminate = someOn && !allOn
              }}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setGroupEnabled(group, e.target.checked)}
            />
          </>
        }
      >
        {f.own.length > 0 && <div className="rules">{f.own.map(renderRow)}</div>}
        {f.kids.length > 0 && <div className="folder-kids">{f.kids.map(renderFolder)}</div>}
        {group.length === 0 && <div className="empty-hint folder-empty">Drop rules or folders here</div>}
      </CollapsibleGroup>
    )
  }

  return (
    <div className="rule-list">
      <div className="panel-head">
        <h3>Rules</h3>
        <button className="small" title="New folder" onClick={() => newFolder('')}>
          <FolderPlus size={14} /> Folder
        </button>
        <button className="primary small" onClick={() => newRule()}>
          <Plus size={14} /> New rule
        </button>
      </div>
      <div className="rules">
        {roots.length === 0 && rules.map(renderRow)}
        {roots.length > 0 && roots.map(renderFolder)}
        {roots.length > 0 && (
          <div className={'loose-rules' + (overFolder === '' ? ' drag-over' : '')} {...dropProps('')}>
            {(loose.length > 0 || dragRule || dragFolder) && <div className="loose-head">Ungrouped</div>}
            {loose.map(renderRow)}
          </div>
        )}
        {rules.length === 0 && roots.length === 0 && (
          <div className="empty-hint">No rules yet , create one to begin.</div>
        )}
      </div>
    </div>
  )
}
