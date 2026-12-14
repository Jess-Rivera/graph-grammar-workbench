import type { Grammar } from 'graph-grammar'

// ============================================================================
// Rule-list folders. A rule's `group` is the path of its folder (`A/B` is B
// inside A), and `Grammar.folders` lists every folder in display order, so a
// folder can exist with no rule in it. Every function here edits the grammar in
// place and returns the folder's new path (or null when nothing was done).
// ============================================================================

/** A group written any way (`A / B`, `A//B`) as one tidy path (`A/B`). */
export const normPath = (g: string | undefined): string =>
  (g ?? '')
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean)
    .join('/')

export const baseName = (p: string): string => p.slice(p.lastIndexOf('/') + 1)
export const parentPath = (p: string): string => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '')
const join = (parent: string, name: string): string => (parent ? `${parent}/${name}` : name)

/** A folder name: no slashes (they would make a sub-folder), no edge spaces. */
export const cleanName = (s: string): string => s.replace(/\//g, '-').trim()

/** Is `p` the folder `of`, or inside it? */
export const isInside = (p: string, of: string): boolean => p === of || p.startsWith(of + '/')

/** Every folder: the saved list first, then any a rule names that it lacks. */
export function folderPaths(g: Grammar): string[] {
  const out: string[] = []
  const add = (p: string) => p && !out.includes(p) && out.push(p)
  for (const f of g.folders ?? []) add(normPath(f))
  for (const r of g.rules) add(normPath(r.group))
  return out
}

/** Make a folder (`parent` is '' for the top level). Null if the name is empty. */
export function addFolder(g: Grammar, parent: string, name: string): string | null {
  const n = cleanName(name)
  if (!n) return null
  const path = join(parent, n)
  g.folders = folderPaths(g)
  if (!g.folders.includes(path)) g.folders.push(path)
  return path
}

/** Re-home every folder and rule at or under `from` so it sits at or under `to`
 *  ('' = the top level, which drops the folder itself). */
function retarget(g: Grammar, from: string, to: string) {
  const swap = (p: string): string => {
    if (!isInside(p, from)) return p
    return to ? to + p.slice(from.length) : p.slice(from.length + 1)
  }
  const next: string[] = []
  for (const p of folderPaths(g).map(swap)) if (p && !next.includes(p)) next.push(p)
  g.folders = next
  for (const r of g.rules) {
    const n = normPath(r.group)
    if (n && isInside(n, from)) r.group = swap(n) || undefined
  }
}

export function renameFolder(g: Grammar, path: string, name: string): string | null {
  const n = cleanName(name)
  if (!n || n === baseName(path)) return null
  const to = join(parentPath(path), n)
  retarget(g, path, to)
  return to
}

/** Put a folder, with all it holds, inside `parent` ('' = the top level).
 *  Null if that would put it inside itself or it is already there. */
export function moveFolder(g: Grammar, path: string, parent: string): string | null {
  if (isInside(parent, path) || parentPath(path) === parent) return null
  const to = join(parent, baseName(path))
  retarget(g, path, to)
  return to
}

/** Delete a folder; what is in it moves up to the folder around it. */
export function deleteFolder(g: Grammar, path: string) {
  retarget(g, path, parentPath(path))
}

/** Move one rule into a folder ('' = out of every folder). */
export function moveRuleTo(g: Grammar, ruleId: string, path: string): boolean {
  const r = g.rules.find((x) => x.id === ruleId)
  if (!r || normPath(r.group) === path) return false
  r.group = path || undefined
  return true
}
