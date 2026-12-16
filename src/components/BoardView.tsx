import { memo, useState, type DragEvent } from "react";
import { STATUS_LABEL, STATUSES, issueKey, type Issue, type Status, type Workspace } from "../model";
import { Avatar, Highlight, Labels } from "./bits";
import { Icon, PriorityIcon, StatusIcon } from "./icons";

interface Props {
  ws: Workspace;
  groups: Record<Status, Issue[]>;
  focusedId: string | null;
  selected: Set<string>;
  query: string;
  manual: boolean;
  onFocus: (id: string) => void;
  onOpen: (id: string) => void;
  onMove: (id: string, status: Status, beforeId: string | null) => void;
  onCreateIn: (s: Status) => void;
}

type Drop = { status: Status; beforeId: string | null } | null;

export function BoardView(p: Props) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop>(null);

  const overColumn = (e: DragEvent, status: Status) => {
    if (!dragId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    // Find the first card whose vertical midpoint is below the pointer: we insert before it.
    const cards = Array.from((e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>("[data-card]"));
    const before = cards.find((c) => c.dataset.card !== dragId && e.clientY < c.getBoundingClientRect().top + c.offsetHeight / 2);
    const next = { status, beforeId: before?.dataset.card ?? null };
    if (!drop || drop.status !== next.status || drop.beforeId !== next.beforeId) setDrop(next);
  };

  const end = () => {
    setDragId(null);
    setDrop(null);
  };

  return (
    <div className="board" aria-label="Board">
      {STATUSES.map((s) => {
        const items = p.groups[s];
        return (
          <section
            key={s}
            className={`col${drop?.status === s ? " is-over" : ""}`}
            aria-label={`${STATUS_LABEL[s]}, ${items.length} issues`}
            onDragOver={(e) => overColumn(e, s)}
            onDrop={(e) => {
              e.preventDefault();
              if (dragId && drop) p.onMove(dragId, drop.status, drop.beforeId);
              end();
            }}
          >
            <header className="col-head">
              <StatusIcon status={s} />
              <span className="group-name">{STATUS_LABEL[s]}</span>
              <span className="group-count">{items.length}</span>
              <button className="icon-btn group-add" aria-label={`Create issue in ${STATUS_LABEL[s]}`} onClick={() => p.onCreateIn(s)}>
                <Icon name="plus" size={14} />
              </button>
            </header>
            <div className="col-body" role="list">
              {items.map((i) => (
                <div key={i.id} role="listitem">
                  {drop?.status === s && drop.beforeId === i.id && <div className="drop-line" />}
                  <Card ws={p.ws} issue={i} focused={p.focusedId === i.id} selected={p.selected.has(i.id)} query={p.query} dragging={dragId === i.id}
                    onFocus={p.onFocus} onOpen={p.onOpen}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", issueKey(p.ws, i));
                      setDragId(i.id);
                    }}
                    onDragEnd={end}
                  />
                </div>
              ))}
              {drop?.status === s && drop.beforeId === null && <div className="drop-line" />}
              {!items.length && <div className="col-empty">No issues</div>}
            </div>
          </section>
        );
      })}
      {!p.manual && <p className="board-note">Sorted by a field: dropping changes status, order follows the sort.</p>}
    </div>
  );
}

const Card = memo(function Card({ ws, issue, focused, selected, query, dragging, onFocus, onOpen, onDragStart, onDragEnd }: {
  ws: Workspace;
  issue: Issue;
  focused: boolean;
  selected: boolean;
  query: string;
  dragging: boolean;
  onFocus: (id: string) => void;
  onOpen: (id: string) => void;
  onDragStart: (e: DragEvent) => void;
  onDragEnd: () => void;
}) {
  const key = issueKey(ws, issue);
  return (
    <article
      id={`row-${issue.id}`}
      data-card={issue.id}
      data-issue={issue.id}
      tabIndex={focused ? 0 : -1}
      aria-label={`${key} ${issue.title}`}
      aria-current={focused || undefined}
      draggable
      className={`card${focused ? " is-focused" : ""}${selected ? " is-selected" : ""}${dragging ? " is-dragging" : ""}`}
      onMouseEnter={() => onFocus(issue.id)}
      onClick={() => onOpen(issue.id)}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      <div className="card-top">
        <span className="row-key">{key}</span>
        <Avatar member={ws.members.find((m) => m.id === issue.assigneeId)} size={18} />
      </div>
      <div className="card-title"><StatusIcon status={issue.status} /><span><Highlight text={issue.title} query={query} /></span></div>
      <div className="card-meta">
        <span className="prio-box"><PriorityIcon priority={issue.priority} /></span>
        <Labels ws={ws} issue={issue} max={2} />
      </div>
    </article>
  );
});
