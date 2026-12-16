// Create-issue dialog. The draft survives closing (sessionStorage) so Esc never loses typing.
import { useEffect, useRef, useState } from "react";
import { PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL, TITLE_MAX, type Priority, type Status, type Workspace } from "../model";
import { validateTitle, ValidationError } from "../store";
import { prettyKeys } from "../keys";

const DRAFT_KEY = "cadence:draft";

export interface Draft {
  title: string;
  description: string;
  status: Status;
  priority: Priority;
  assigneeId: string | null;
  labelIds: string[];
}

const empty = (status: Status): Draft => ({ title: "", description: "", status, priority: 0, assigneeId: null, labelIds: [] });

function readDraft(status: Status): Draft {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null");
    return d && typeof d.title === "string" ? { ...empty(status), ...d } : empty(status);
  } catch {
    return empty(status);
  }
}

export function CreateIssue({ ws, defaultStatus, onCreate, onClose }: {
  ws: Workspace;
  defaultStatus: Status;
  onCreate: (d: Draft) => void;
  onClose: () => void;
}) {
  const [d, setD] = useState<Draft>(() => readDraft(defaultStatus));
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const title = useRef<HTMLInputElement>(null);

  useEffect(() => title.current?.focus(), []);
  useEffect(() => {
    try {
      if (d.title || d.description) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
      else sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* draft persistence is best effort */
    }
  }, [d]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setD((x) => ({ ...x, [k]: v }));
    if (k === "title") setError(null);
  };

  const submit = () => {
    try {
      validateTitle(d.title);
    } catch (e) {
      if (e instanceof ValidationError) {
        setError(e.message);
        title.current?.focus();
        return;
      }
      throw e;
    }
    onCreate(d);
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
    if (more) {
      setD({ ...empty(d.status), priority: d.priority, assigneeId: d.assigneeId, labelIds: d.labelIds });
      title.current?.focus();
    } else onClose();
  };

  const count = d.title.trim().length;

  return (
    <div className="scrim scrim-top" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className="create pop-in"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-h"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            submit();
          }
        }}
      >
        <div className="create-head">
          <span className="crumb">{ws.key}</span>
          <span className="crumb-sep">›</span>
          <h2 id="create-h">New issue</h2>
          {(d.title || d.description) && <span className="draft-note">Draft saved</span>}
        </div>
        <label className="sr-only" htmlFor="create-title">Title</label>
        <input
          id="create-title"
          ref={title}
          className={`create-title${error ? " has-error" : ""}`}
          placeholder="Issue title"
          value={d.title}
          maxLength={TITLE_MAX + 50}
          aria-invalid={!!error}
          aria-describedby="create-err"
          onChange={(e) => set("title", e.target.value)}
        />
        <p id="create-err" className="field-error" role="alert">
          {error ?? (count > TITLE_MAX - 20 ? `${count}/${TITLE_MAX}` : "")}
        </p>
        <label className="sr-only" htmlFor="create-desc">Description</label>
        <textarea id="create-desc" className="create-desc" placeholder="Add a description…" rows={4} value={d.description} onChange={(e) => set("description", e.target.value)} />
        <div className="create-props">
          <label className="prop-select">
            <span className="sr-only">Status</span>
            <select value={d.status} onChange={(e) => set("status", e.target.value as Status)}>
              {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </label>
          <label className="prop-select">
            <span className="sr-only">Priority</span>
            <select value={d.priority} onChange={(e) => set("priority", Number(e.target.value) as Priority)}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
            </select>
          </label>
          <label className="prop-select">
            <span className="sr-only">Assignee</span>
            <select value={d.assigneeId ?? ""} onChange={(e) => set("assigneeId", e.target.value || null)}>
              <option value="">Unassigned</option>
              {ws.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
          <div className="label-toggles" role="group" aria-label="Labels">
            {ws.labels.map((l) => {
              const on = d.labelIds.includes(l.id);
              return (
                <button
                  key={l.id}
                  type="button"
                  className={`chip${on ? " is-on" : ""}`}
                  aria-pressed={on}
                  onClick={() => set("labelIds", on ? d.labelIds.filter((x) => x !== l.id) : [...d.labelIds, l.id])}
                >
                  <i className="dot" style={{ background: l.color }} />
                  {l.name}
                </button>
              );
            })}
          </div>
        </div>
        <div className="create-foot">
          <label className="toggle">
            <input type="checkbox" checked={more} onChange={(e) => setMore(e.target.checked)} />
            Create more
          </label>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">
            Create issue <span className="kbds">{prettyKeys("mod+enter").map((k) => <kbd key={k}>{k}</kbd>)}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
