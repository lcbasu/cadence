import { memo } from "react";
import { PRIORITY_LABEL, STATUS_LABEL, STATUSES, issueKey, type Issue, type Status, type Workspace } from "../model";
import { Avatar, Highlight, Labels, shortDate } from "./bits";
import { Icon, PriorityIcon, StatusIcon } from "./icons";

interface Props {
  ws: Workspace;
  groups: Record<Status, Issue[]>;
  collapsed: Set<Status>;
  focusedId: string | null;
  selected: Set<string>;
  query: string;
  onToggleGroup: (s: Status) => void;
  onFocus: (id: string) => void;
  onOpen: (id: string) => void;
  onToggleSelect: (id: string, range: boolean) => void;
  onCreateIn: (s: Status) => void;
  onPick: (kind: "status" | "priority" | "assignee", id: string) => void;
}

export function ListView(p: Props) {
  return (
    <div className="list" role="listbox" aria-label="Issues" aria-multiselectable="true">
      {STATUSES.map((s) => {
        const items = p.groups[s];
        if (!items.length) return null;
        const open = !p.collapsed.has(s);
        return (
          <section key={s} className="group" aria-label={`${STATUS_LABEL[s]}, ${items.length} issues`}>
            <div className="group-head">
              <button className="group-toggle" aria-expanded={open} onClick={() => p.onToggleGroup(s)}>
                <span className={`chev${open ? " is-open" : ""}`}><Icon name="chevron" size={12} /></span>
                <StatusIcon status={s} />
                <span className="group-name">{STATUS_LABEL[s]}</span>
                <span className="group-count">{items.length}</span>
              </button>
              <button className="icon-btn group-add" aria-label={`Create issue in ${STATUS_LABEL[s]}`} onClick={() => p.onCreateIn(s)}>
                <Icon name="plus" size={14} />
              </button>
            </div>
            {open && items.map((i) => (
              <Row key={i.id} ws={p.ws} issue={i} focused={p.focusedId === i.id} selected={p.selected.has(i.id)} query={p.query}
                onFocus={p.onFocus} onOpen={p.onOpen} onToggleSelect={p.onToggleSelect} onPick={p.onPick} />
            ))}
          </section>
        );
      })}
    </div>
  );
}

const Row = memo(function Row({ ws, issue, focused, selected, query, onFocus, onOpen, onToggleSelect, onPick }: {
  ws: Workspace;
  issue: Issue;
  focused: boolean;
  selected: boolean;
  query: string;
  onFocus: (id: string) => void;
  onOpen: (id: string) => void;
  onToggleSelect: (id: string, range: boolean) => void;
  onPick: Props["onPick"];
}) {
  const key = issueKey(ws, issue);
  const member = ws.members.find((m) => m.id === issue.assigneeId);
  return (
    <div
      id={`row-${issue.id}`}
      data-issue={issue.id}
      role="option"
      aria-label={`${key} ${issue.title}, ${STATUS_LABEL[issue.status]}, ${PRIORITY_LABEL[issue.priority]}${member ? `, ${member.name}` : ""}`}
      aria-selected={selected}
      aria-current={focused || undefined}
      tabIndex={focused ? 0 : -1}
      className={`row${focused ? " is-focused" : ""}${selected ? " is-selected" : ""}`}
      onMouseEnter={() => onFocus(issue.id)}
      onClick={(e) => {
        if (e.shiftKey || e.metaKey || e.ctrlKey) onToggleSelect(issue.id, e.shiftKey);
        else onOpen(issue.id);
      }}
    >
      <label className="row-check" onClick={(e) => e.stopPropagation()}>
        <input type="checkbox" checked={selected} tabIndex={-1} aria-label={`Select ${key}`} onChange={(e) => onToggleSelect(issue.id, (e.nativeEvent as MouseEvent).shiftKey)} />
      </label>
      <button className="row-ico" tabIndex={-1} aria-label={`Priority for ${key}`} onClick={(e) => { e.stopPropagation(); onPick("priority", issue.id); }}>
        <PriorityIcon priority={issue.priority} />
      </button>
      <span className="row-key">{key}</span>
      <button className="row-ico" tabIndex={-1} aria-label={`Status for ${key}`} onClick={(e) => { e.stopPropagation(); onPick("status", issue.id); }}>
        <StatusIcon status={issue.status} />
      </button>
      <span className="row-title"><Highlight text={issue.title} query={query} /></span>
      <span className="row-meta">
        <Labels ws={ws} issue={issue} />
        <span className="row-date">{shortDate(issue.createdAt)}</span>
        <button className="row-ico" tabIndex={-1} aria-label={`Assignee for ${key}`} onClick={(e) => { e.stopPropagation(); onPick("assignee", issue.id); }}>
          <Avatar member={member} />
        </button>
      </span>
    </div>
  );
});
