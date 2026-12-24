import { useEffect, useRef } from 'react'
import { Trash2 } from 'lucide-react'
import type { ConsoleEntry, GraphDiff, LogPart } from '../../populate.ts'

const time = (ms: number) => new Date(ms).toLocaleTimeString()

function Parts({ parts, onNode }: { parts: LogPart[]; onNode: (id: string) => void }) {
  return (
    <>
      {parts.map((p, i) =>
        p.nodeId ? (
          <button key={i} className="pc-node" title="Select this node" onClick={() => onNode(p.nodeId!)}>
            {p.text}
          </button>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  )
}

function summaryText(ms: number, d: GraphDiff): string {
  return [
    `${d.propsChanged} props`,
    `${d.labelsChanged} labels`,
    `nodes +${d.nodesAdded}/-${d.nodesRemoved}`,
    `links +${d.linksAdded}/-${d.linksRemoved}`,
    `${d.globalsChanged} globals`,
    `${Math.round(ms)} ms`,
  ].join(' · ')
}

function Entry({ entry, file, onNode }: { entry: ConsoleEntry; file: string; onNode: (id: string) => void }) {
  switch (entry.kind) {
    case 'run':
      return (
        <div className="pc-run">
          Run {time(entry.at)} · {file} saved {entry.savedAt ? time(entry.savedAt) : 'at an unknown time'}
        </div>
      )
    case 'log':
      return (
        <div className={'pc-log pc-' + entry.level}>
          {entry.line !== undefined && <span className="pc-at">{`${file}:${entry.line}`}</span>}
          <Parts parts={entry.parts} onNode={onNode} />
        </div>
      )
    case 'error':
      return (
        <div className="pc-log pc-error">
          <div>{entry.message}</div>
          {entry.line !== undefined && (
            <div className="pc-at">
              {file}:{entry.line}:{entry.col}
            </div>
          )}
          {entry.code && <code className="pc-code">{entry.code}</code>}
          {entry.frames.length > 1 &&
            entry.frames.map((f, i) => (
              <div key={i} className="pc-frame">
                at {f.fn || '(anonymous)'} ({file}:{f.line}:{f.col})
              </div>
            ))}
        </div>
      )
    case 'summary':
      return <div className="pc-summary">{summaryText(entry.ms, entry.diff)}</div>
  }
}

/** The Populate or Generate tab's console: one block per Run, kept until Clear. */
export function PopulateConsole({
  entries,
  file,
  onNode,
  onClear,
}: {
  entries: ConsoleEntry[]
  /** The script's file name, shown beside each line number. */
  file: string
  onNode: (id: string) => void
  onClear: () => void
}) {
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [entries.length])

  return (
    <div className="populate-console">
      <div className="pc-list" ref={listRef}>
        {entries.length === 0 ? (
          <div className="muted">Nothing yet. Click Run.</div>
        ) : (
          entries.map((e, i) => <Entry key={i} entry={e} file={file} onNode={onNode} />)
        )}
      </div>
      <div className="pc-foot">
        <button className="small" onClick={onClear} disabled={entries.length === 0}>
          <Trash2 size={13} /> Clear
        </button>
      </div>
    </div>
  )
}
