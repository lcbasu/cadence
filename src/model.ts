// Domain model. Plain data only: everything here is serialisable and versioned by persist.ts.

export const STATUSES = ["backlog", "todo", "in_progress", "in_review", "done", "canceled"] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  backlog: "Backlog",
  todo: "Todo",
  in_progress: "In Progress",
  in_review: "In Review",
  done: "Done",
  canceled: "Canceled",
};

/** 0 = no priority, 1 = urgent … 4 = low (lower number sorts first, 0 sorts last). */
export const PRIORITIES = [1, 2, 3, 4, 0] as const;
export type Priority = 0 | 1 | 2 | 3 | 4;
export const PRIORITY_LABEL: Record<Priority, string> = { 0: "No priority", 1: "Urgent", 2: "High", 3: "Medium", 4: "Low" };

export interface Label {
  id: string;
  name: string;
  color: string;
}

export interface Member {
  id: string;
  name: string;
  initials: string;
  color: string;
}

export interface Issue {
  id: string;
  number: number;
  title: string;
  description: string;
  status: Status;
  priority: Priority;
  labelIds: string[];
  assigneeId: string | null;
  createdAt: number;
  updatedAt: number;
  /** Manual order inside a status column; fractional so a move touches one record. */
  rank: number;
}

export interface Workspace {
  key: string;
  name: string;
  nextNumber: number;
  issues: Record<string, Issue>;
  labels: Label[];
  members: Member[];
}

export const TITLE_MAX = 200;
export const DESCRIPTION_MAX = 5000;

export const issueKey = (ws: Pick<Workspace, "key">, issue: Pick<Issue, "number">) => `${ws.key}-${issue.number}`;

const LABELS: Label[] = [
  { id: "l-bug", name: "Bug", color: "#E5484D" },
  { id: "l-feature", name: "Feature", color: "#8E4EC6" },
  { id: "l-design", name: "Design", color: "#0090FF" },
  { id: "l-perf", name: "Performance", color: "#E8590C" },
  { id: "l-a11y", name: "Accessibility", color: "#30A46C" },
];

const MEMBERS: Member[] = [
  { id: "m-maya", name: "Maya Ortiz", initials: "MO", color: "#E8590C" },
  { id: "m-dev", name: "Dev Patel", initials: "DP", color: "#0090FF" },
  { id: "m-sam", name: "Sam Lee", initials: "SL", color: "#30A46C" },
  { id: "m-ana", name: "Ana Costa", initials: "AC", color: "#8E4EC6" },
];

type Seed = [string, Status, Priority, string[], string | null, string?];
const SEEDS: Seed[] = [
  ["Command palette opens in under 50 ms", "in_progress", 1, ["l-perf"], "m-maya", "Measure from keydown to first paint of the palette. Budget is 50 ms on a mid-range laptop."],
  ["Board drag and drop keeps scroll position", "in_review", 2, ["l-bug"], "m-dev"],
  ["Keyboard-only flow for creating an issue", "done", 2, ["l-a11y", "l-feature"], "m-sam"],
  ["Empty state for a filter with no matches", "todo", 3, ["l-design"], "m-ana"],
  ["Undo restores a deleted issue in place", "done", 1, ["l-feature"], "m-maya"],
  ["Focus ring visible on every interactive element", "todo", 2, ["l-a11y"], "m-sam"],
  ["Mobile layout below 768 px collapses the sidebar", "in_progress", 3, ["l-design"], "m-ana"],
  ["Sync edits across open tabs", "backlog", 3, ["l-feature"], null],
  ["Storage full: keep working in memory and warn", "todo", 2, ["l-bug"], "m-dev"],
  ["Reduced-motion users get instant transitions", "backlog", 4, ["l-a11y"], null],
  ["Search highlights matching words in titles", "backlog", 4, ["l-feature"], "m-maya"],
  ["Old schema migrates without data loss", "in_review", 1, ["l-bug"], "m-dev"],
  ["Remove the legacy settings page", "canceled", 0, [], null],
];

/** Deterministic seed so tests, screenshots and the film always see the same workspace. */
export function seedWorkspace(now = Date.UTC(2026, 11, 14, 9, 0, 0)): Workspace {
  const issues: Record<string, Issue> = {};
  SEEDS.forEach(([title, status, priority, labelIds, assigneeId, description], i) => {
    const id = `i-${i + 1}`;
    issues[id] = {
      id,
      number: i + 1,
      title,
      description: description ?? "",
      status,
      priority,
      labelIds,
      assigneeId,
      createdAt: now - (SEEDS.length - i) * 3_600_000,
      updatedAt: now - (SEEDS.length - i) * 1_800_000,
      rank: i + 1,
    };
  });
  return { key: "CAD", name: "Cadence", nextNumber: SEEDS.length + 1, issues, labels: LABELS, members: MEMBERS };
}
