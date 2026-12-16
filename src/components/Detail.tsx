// Issue detail panel: inline title/description editing with validation, property pickers, prev/next.
import { useEffect, useRef, useState } from "react";
import { DESCRIPTION_MAX, PRIORITY_LABEL, STATUS_LABEL, issueKey, type Issue, type Workspace } from "../model";
import { validateTitle, ValidationError, type IssuePatch } from "../store";
import { Avatar, relTime } from "./bits";
import { Icon, PriorityIcon, StatusIcon } from "./icons";

export function Detail({ ws, issue, position, onClose, onUpdate, onPick, onDelete, onStep }: {
  ws: Workspace;
  issue: Issue;
  position: { index: number; total: number };
  onClose: () => void;
  onUpdate: (patch: IssuePatch) => void;
  onPick: (kind: "status" | "priority" | "assignee" | "label") => void;
  onDelete: () => void;
  onStep: (dir: 1 | -1) => void;
}) {
  const [title, setTitle] = useState(issue.title);
  const [desc, setDesc] = useState(issue.description);
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const panel = useRef<HTMLElement>(null);

  // Outside changes (undo, another tab, a picker) flow back into the fields unless the user is typing in them.
  useEffect(() => {
    if (document.activeElement !== titleRef.current) setTitle(issue.title);
  }, [issue.title]);
  useEffect(() => {
    if (!(document.activeElement instanceof HTMLTextAreaElement && document.activeElement.classList.contains("detail-desc"))) setDesc(issue.description);
  }, [issue.description]);
  useEffect(() => {
    setError(null);
    panel.current?.focus();
  }, [issue.id]);

  const commitTitle = () => {
    try {
      const clean = validateTitle(title);
      setError(null);
      if (clean !== issue.title) onUpdate({ title: clean });
      setTitle(clean);
    } catch (e) {
      if (e instanceof ValidationError) setError(e.message);
      else throw e;
    }
  };

  const key = issueKey(ws, issue);
  const member = ws.members.find((m) => m.id === issue.assigneeId);
  const labels = issue.labelIds.map((id) => ws.labels.find((l) => l.id === id)).filter(Boolean);

  return (
    <aside ref={panel} className="detail slide-in" aria-label={`Issue ${key}`} tabIndex={-1}>
      <div className="detail-bar">
        <span className="crumb">{ws.key}</span>
        <span className="crumb-sep">›</span>
        <span className="crumb strong">{key}</span>
        <span className="detail-pos">{position.index + 1} / {position.total}</span>
        <button className="icon-btn" aria-label="Previous issue (k)" onClick={() => onStep(-1)}><span className="flip"><Icon name="chevron" size={14} /></span></button>
        <button className="icon-btn" aria-label="Next issue (j)" onClick={() => onStep(1)}><Icon name="chevron" size={14} /></button>
        <button className="icon-btn" aria-label="Close (Esc)" onClick={onClose}><Icon name="close" /></button>
      </div>
      <div className="detail-body">
        <label className="sr-only" htmlFor="detail-title">Title</label>
        <textarea
          id="detail-title"
          ref={titleRef}
          className={`detail-title${error ? " has-error" : ""}`}
          rows={1}
          value={title}
          aria-invalid={!!error}
          aria-describedby="detail-err"
          onChange={(e) => {
            setTitle(e.target.value.replace(/\n/g, ""));
            setError(null);
          }}
          onBlur={commitTitle}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitTitle();
              (e.target as HTMLElement).blur();
            } else if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setTitle(issue.title);
              setError(null);
              (e.target as HTMLElement).blur();
            }
          }}
        />
        <p id="detail-err" className="field-error" role="alert">{error ?? ""}</p>
        <label className="sr-only" htmlFor="detail-desc">Description</label>
        <textarea
          id="detail-desc"
          className="detail-desc"
          placeholder="Add a description…"
          value={desc}
          maxLength={DESCRIPTION_MAX}
          onChange={(e) => setDesc(e.target.value)}
          onBlur={() => desc !== issue.description && onUpdate({ description: desc })}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              (e.target as HTMLElement).blur();
            }
          }}
        />
        <dl className="props">
          <dt>Status</dt>
          <dd><button className="prop" onClick={() => onPick("status")}><StatusIcon status={issue.status} />{STATUS_LABEL[issue.status]}<kbd>S</kbd></button></dd>
          <dt>Priority</dt>
          <dd><button className="prop" onClick={() => onPick("priority")}><PriorityIcon priority={issue.priority} />{PRIORITY_LABEL[issue.priority]}<kbd>P</kbd></button></dd>
          <dt>Assignee</dt>
          <dd><button className="prop" onClick={() => onPick("assignee")}><Avatar member={member} size={18} />{member?.name ?? "Unassigned"}<kbd>A</kbd></button></dd>
          <dt>Labels</dt>
          <dd>
            <button className="prop" onClick={() => onPick("label")}>
              {labels.length ? labels.map((l) => <span key={l!.id} className="label-pill"><i className="dot" style={{ background: l!.color }} />{l!.name}</span>) : "Add label"}
              <kbd>L</kbd>
            </button>
          </dd>
        </dl>
        <p className="detail-times">Created {relTime(issue.createdAt)} · Updated {relTime(issue.updatedAt)}</p>
        <button className="btn btn-danger" onClick={onDelete}>Delete issue</button>
      </div>
    </aside>
  );
}
