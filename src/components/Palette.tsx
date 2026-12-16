// Command palette (mod+K): fuzzy over commands and issues in one ranked list.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { rank, segments } from "../fuzzy";
import { prettyKeys } from "../keys";
import type { Issue } from "../model";
import { StatusIcon } from "./icons";

export interface Command {
  id: string;
  label: string;
  keys?: string;
  run: () => void;
}

type Row = { kind: "cmd"; cmd: Command; text: string } | { kind: "issue"; issue: Issue; text: string };

export function Palette({ commands, issues, issueKey, onOpenIssue, onClose }: {
  commands: Command[];
  issues: Issue[];
  issueKey: (i: Issue) => string;
  onOpenIssue: (i: Issue) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  const rows = useMemo(() => {
    const all: Row[] = [
      ...commands.map((cmd) => ({ kind: "cmd" as const, cmd, text: cmd.label })),
      ...issues.map((issue) => ({ kind: "issue" as const, issue, text: `${issueKey(issue)} ${issue.title}` })),
    ];
    if (!q.trim()) return all.slice(0, commands.length + 6).map((item) => ({ item, hits: [] as number[] }));
    return rank(q, all, (r) => r.text, 30).map(({ item, match }) => ({ item, hits: match.hits }));
  }, [q, commands, issues, issueKey]);

  useEffect(() => input.current?.focus(), []);
  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  const run = (r: Row | undefined) => {
    if (!r) return;
    onClose();
    if (r.kind === "cmd") r.cmd.run();
    else onOpenIssue(r.issue);
  };

  return (
    <div className="scrim scrim-top" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette pop-in" role="dialog" aria-modal="true" aria-label="Command palette">
        <input
          ref={input}
          className="palette-input"
          placeholder="Type a command or search issues…"
          value={q}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={rows.length ? `${listId}-${active}` : undefined}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, rows.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              run(rows[active]?.item);
            } else if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              onClose();
            }
          }}
        />
        <ul className="palette-list" role="listbox" id={listId} aria-label="Results">
          {rows.length === 0 && <li className="picker-empty">Nothing matches “{q}”. Try fewer letters.</li>}
          {rows.map(({ item, hits }, i) => (
            <li
              key={item.kind === "cmd" ? item.cmd.id : item.issue.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={`palette-row${i === active ? " is-active" : ""}`}
              onMouseMove={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                run(item);
              }}
            >
              {item.kind === "issue" ? <StatusIcon status={item.issue.status} /> : <span className="palette-dot" aria-hidden="true" />}
              <span className="palette-text">
                {segments(item.text, hits).map((s, k) => (s.hit ? <mark key={k}>{s.text}</mark> : <span key={k}>{s.text}</span>))}
              </span>
              <span className="palette-kind">{item.kind === "cmd" ? "Command" : "Issue"}</span>
              {item.kind === "cmd" && item.cmd.keys && (
                <span className="kbds">{prettyKeys(item.cmd.keys).map((k, j) => (k === "then" ? <span key={j} className="then">then</span> : <kbd key={j}>{k}</kbd>))}</span>
              )}
            </li>
          ))}
        </ul>
        <div className="palette-foot"><kbd>↑</kbd><kbd>↓</kbd> move <kbd>↵</kbd> run <kbd>Esc</kbd> close</div>
      </div>
    </div>
  );
}
