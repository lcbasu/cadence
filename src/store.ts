// The single state machine. Every change is an Action through reduce(); history wraps it for undo/redo.
import {
  DESCRIPTION_MAX,
  PRIORITIES,
  STATUSES,
  TITLE_MAX,
  type Issue,
  type Priority,
  type Status,
  type Workspace,
} from "./model";

export type IssuePatch = Partial<Pick<Issue, "title" | "description" | "status" | "priority" | "labelIds" | "assigneeId">>;

export type Action =
  | { type: "create"; id: string; now: number; draft: { title: string; description?: string; status?: Status; priority?: Priority; labelIds?: string[]; assigneeId?: string | null } }
  | { type: "update"; ids: string[]; patch: IssuePatch; now: number }
  | { type: "toggleLabel"; ids: string[]; labelId: string; now: number }
  | { type: "move"; id: string; status: Status; beforeId: string | null; now: number }
  | { type: "delete"; ids: string[] }
  | { type: "replace"; workspace: Workspace };

export class ValidationError extends Error {}

export function validateTitle(raw: string): string {
  const title = raw.replace(/\s+/g, " ").trim();
  if (!title) throw new ValidationError("Give the issue a title.");
  if (title.length > TITLE_MAX) throw new ValidationError(`Keep the title under ${TITLE_MAX} characters (now ${title.length}).`);
  return title;
}

function cleanPatch(ws: Workspace, patch: IssuePatch): IssuePatch {
  const out: IssuePatch = {};
  if (patch.title !== undefined) out.title = validateTitle(patch.title);
  if (patch.description !== undefined) out.description = patch.description.slice(0, DESCRIPTION_MAX);
  if (patch.status !== undefined) {
    if (!STATUSES.includes(patch.status)) throw new ValidationError(`Unknown status ${patch.status}`);
    out.status = patch.status;
  }
  if (patch.priority !== undefined) {
    if (!(PRIORITIES as readonly number[]).includes(patch.priority)) throw new ValidationError(`Unknown priority ${patch.priority}`);
    out.priority = patch.priority;
  }
  if (patch.assigneeId !== undefined) {
    if (patch.assigneeId !== null && !ws.members.some((m) => m.id === patch.assigneeId)) throw new ValidationError("Unknown assignee");
    out.assigneeId = patch.assigneeId;
  }
  if (patch.labelIds !== undefined) out.labelIds = [...new Set(patch.labelIds)].filter((id) => ws.labels.some((l) => l.id === id));
  return out;
}

const maxRank = (ws: Workspace, status: Status) =>
  Object.values(ws.issues).reduce((m, i) => (i.status === status ? Math.max(m, i.rank) : m), 0);

/** Pure: returns the same object when nothing changed, so history never records a no-op. */
export function reduce(ws: Workspace, action: Action): Workspace {
  switch (action.type) {
    case "create": {
      const d = action.draft;
      const status = d.status ?? "todo";
      const base = cleanPatch(ws, { title: d.title, description: d.description ?? "", status, priority: d.priority ?? 0, labelIds: d.labelIds ?? [], assigneeId: d.assigneeId ?? null });
      if (ws.issues[action.id]) throw new ValidationError("Duplicate id");
      const issue: Issue = {
        id: action.id,
        number: ws.nextNumber,
        title: base.title!,
        description: base.description ?? "",
        status,
        priority: base.priority ?? 0,
        labelIds: base.labelIds ?? [],
        assigneeId: base.assigneeId ?? null,
        createdAt: action.now,
        updatedAt: action.now,
        rank: maxRank(ws, status) + 1,
      };
      return { ...ws, nextNumber: ws.nextNumber + 1, issues: { ...ws.issues, [issue.id]: issue } };
    }
    case "update": {
      const patch = cleanPatch(ws, action.patch);
      let changed = false;
      const issues = { ...ws.issues };
      for (const id of action.ids) {
        const cur = issues[id];
        if (!cur) continue;
        const keys = Object.keys(patch) as (keyof IssuePatch)[];
        const differs = keys.some((k) => JSON.stringify(cur[k]) !== JSON.stringify(patch[k]));
        if (!differs) continue;
        const next: Issue = { ...cur, ...patch, updatedAt: action.now } as Issue;
        if (patch.status && patch.status !== cur.status) next.rank = maxRank({ ...ws, issues }, patch.status) + 1;
        issues[id] = next;
        changed = true;
      }
      return changed ? { ...ws, issues } : ws;
    }
    case "toggleLabel": {
      const targets = action.ids.map((id) => ws.issues[id]).filter((i): i is Issue => !!i);
      if (!targets.length || !ws.labels.some((l) => l.id === action.labelId)) return ws;
      // Like a multi-select checkbox: if every target has it, remove; otherwise add to all.
      const allHave = targets.every((i) => i.labelIds.includes(action.labelId));
      const issues = { ...ws.issues };
      for (const i of targets) {
        const labelIds = allHave ? i.labelIds.filter((l) => l !== action.labelId) : [...new Set([...i.labelIds, action.labelId])];
        issues[i.id] = { ...i, labelIds, updatedAt: action.now };
      }
      return { ...ws, issues };
    }
    case "move": {
      const cur = ws.issues[action.id];
      if (!cur) return ws;
      const column = Object.values(ws.issues)
        .filter((i) => i.status === action.status && i.id !== action.id)
        .sort((a, b) => a.rank - b.rank);
      const idx = action.beforeId ? column.findIndex((i) => i.id === action.beforeId) : -1;
      let rank: number;
      if (idx === -1) rank = (column.at(-1)?.rank ?? 0) + 1;
      else {
        const before = column[idx]!.rank;
        const prev = idx > 0 ? column[idx - 1]!.rank : before - 1;
        rank = (prev + before) / 2;
      }
      if (cur.status === action.status && cur.rank === rank) return ws;
      return { ...ws, issues: { ...ws.issues, [cur.id]: { ...cur, status: action.status, rank, updatedAt: action.now } } };
    }
    case "delete": {
      const present = action.ids.filter((id) => ws.issues[id]);
      if (!present.length) return ws;
      const issues = { ...ws.issues };
      for (const id of present) delete issues[id];
      return { ...ws, issues };
    }
    case "replace":
      return action.workspace;
  }
}

// ---------- history ----------

export interface History {
  past: Workspace[];
  present: Workspace;
  future: Workspace[];
}

export const HISTORY_LIMIT = 100;

export type HistoryAction = Action | { type: "undo" } | { type: "redo" } | { type: "external"; workspace: Workspace };

export function historyReduce(h: History, action: HistoryAction): History {
  switch (action.type) {
    case "undo": {
      const prev = h.past.at(-1);
      return prev ? { past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future] } : h;
    }
    case "redo": {
      const next = h.future[0];
      return next ? { past: [...h.past, h.present], present: next, future: h.future.slice(1) } : h;
    }
    case "external":
      // Another tab wrote newer data: adopt it, but never let undo jump back across tabs.
      return { past: [], present: action.workspace, future: [] };
    default: {
      const present = reduce(h.present, action);
      if (present === h.present) return h;
      return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present, future: [] };
    }
  }
}

// ---------- queries ----------

export interface Filters {
  statuses: Status[];
  priorities: Priority[];
  labelIds: string[];
  assigneeIds: (string | null)[];
  query: string;
}

export const EMPTY_FILTERS: Filters = { statuses: [], priorities: [], labelIds: [], assigneeIds: [], query: "" };

export const filtersActive = (f: Filters) =>
  f.statuses.length + f.priorities.length + f.labelIds.length + f.assigneeIds.length > 0 || f.query.trim() !== "";

export type Ordering = "manual" | "priority" | "updated" | "created";

const prioritySort = (p: Priority) => (p === 0 ? 5 : p);

export function selectIssues(ws: Workspace, f: Filters, ordering: Ordering = "manual"): Issue[] {
  const words = f.query.toLowerCase().split(/\s+/).filter(Boolean);
  const keyOf = (i: Issue) => `${ws.key}-${i.number}`.toLowerCase();
  const list = Object.values(ws.issues).filter((i) => {
    if (f.statuses.length && !f.statuses.includes(i.status)) return false;
    if (f.priorities.length && !f.priorities.includes(i.priority)) return false;
    if (f.labelIds.length && !f.labelIds.some((l) => i.labelIds.includes(l))) return false;
    if (f.assigneeIds.length && !f.assigneeIds.includes(i.assigneeId)) return false;
    if (words.length) {
      const hay = `${keyOf(i)} ${i.title} ${i.description}`.toLowerCase();
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
  const cmp: Record<Ordering, (a: Issue, b: Issue) => number> = {
    manual: (a, b) => a.rank - b.rank,
    priority: (a, b) => prioritySort(a.priority) - prioritySort(b.priority) || a.rank - b.rank,
    updated: (a, b) => b.updatedAt - a.updatedAt,
    created: (a, b) => b.createdAt - a.createdAt,
  };
  return list.sort((a, b) => cmp[ordering](a, b) || a.number - b.number);
}

export function groupByStatus(issues: Issue[]): Record<Status, Issue[]> {
  const out = Object.fromEntries(STATUSES.map((s) => [s, [] as Issue[]])) as Record<Status, Issue[]>;
  for (const i of issues) out[i.status].push(i);
  return out;
}
