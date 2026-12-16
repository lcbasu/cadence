// Versioned local persistence. Never throws into the UI: every failure becomes a typed result the app can explain.
import { STATUSES, seedWorkspace, type Issue, type Workspace } from "./model";

export const STORAGE_KEY = "cadence:workspace";
export const SCHEMA_VERSION = 2;

export interface Envelope {
  v: number;
  savedAt: number;
  writer: string;
  workspace: Workspace;
}

export type LoadResult =
  | { kind: "fresh"; workspace: Workspace }
  | { kind: "loaded"; workspace: Workspace; savedAt: number; migratedFrom?: number }
  | { kind: "recovered"; workspace: Workspace; backupKey: string; reason: string };

export type SaveResult = { ok: true } | { ok: false; reason: "quota" | "unavailable" };

function isWorkspace(x: unknown): x is Workspace {
  if (!x || typeof x !== "object") return false;
  const w = x as Workspace;
  return (
    typeof w.key === "string" &&
    typeof w.nextNumber === "number" &&
    !!w.issues &&
    typeof w.issues === "object" &&
    Array.isArray(w.labels) &&
    Array.isArray(w.members) &&
    Object.values(w.issues).every(
      (i: Issue) => typeof i.id === "string" && typeof i.title === "string" && STATUSES.includes(i.status) && typeof i.rank === "number",
    )
  );
}

/**
 * v1 stored issues as an array and had no manual rank. v2 keys issues by id and adds `rank`.
 * Each step is a pure function so a v1 file walks v1 -> v2 -> … without data loss.
 */
const MIGRATIONS: Record<number, (data: any) => any> = {
  1: (data) => {
    const issues: Record<string, Issue> = {};
    (data.issues as Omit<Issue, "rank">[]).forEach((i, n) => (issues[i.id] = { ...i, rank: n + 1 }));
    return { ...data, issues };
  },
};

export function migrate(env: { v: number; workspace: unknown }): Workspace {
  let data = env.workspace;
  for (let v = env.v; v < SCHEMA_VERSION; v++) {
    const step = MIGRATIONS[v];
    if (!step) throw new Error(`No migration from schema v${v}`);
    data = step(data);
  }
  if (!isWorkspace(data)) throw new Error("Saved workspace failed validation");
  return data;
}

export function load(storage: Storage | null, now = Date.now()): LoadResult {
  if (!storage) return { kind: "fresh", workspace: seedWorkspace() };
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { kind: "fresh", workspace: seedWorkspace() };
  }
  if (raw === null) return { kind: "fresh", workspace: seedWorkspace() };
  try {
    const env = JSON.parse(raw) as Envelope;
    if (typeof env?.v !== "number") throw new Error("Missing schema version");
    if (env.v > SCHEMA_VERSION) throw new Error(`Saved by a newer version (v${env.v})`);
    const workspace = migrate(env);
    return env.v === SCHEMA_VERSION
      ? { kind: "loaded", workspace, savedAt: env.savedAt }
      : { kind: "loaded", workspace, savedAt: env.savedAt, migratedFrom: env.v };
  } catch (e) {
    // Keep the unreadable bytes so nothing is ever silently destroyed, then start clean.
    const backupKey = `${STORAGE_KEY}:backup:${now}`;
    try {
      storage.setItem(backupKey, raw);
    } catch {
      /* storage full: the original stays under STORAGE_KEY until the next good save */
    }
    return { kind: "recovered", workspace: seedWorkspace(), backupKey, reason: (e as Error).message };
  }
}

export function save(storage: Storage | null, workspace: Workspace, writer: string, now = Date.now()): SaveResult {
  if (!storage) return { ok: false, reason: "unavailable" };
  const env: Envelope = { v: SCHEMA_VERSION, savedAt: now, writer, workspace };
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(env));
    return { ok: true };
  } catch (e) {
    const name = (e as DOMException)?.name;
    return { ok: false, reason: name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED" ? "quota" : "unavailable" };
  }
}

/** Parses a cross-tab `storage` event; returns null for our own writes or anything unreadable. */
export function fromStorageEvent(key: string | null, newValue: string | null, self: string): Workspace | null {
  if (key !== STORAGE_KEY || !newValue) return null;
  try {
    const env = JSON.parse(newValue) as Envelope;
    if (env.writer === self) return null;
    return migrate(env);
  } catch {
    return null;
  }
}

export function safeStorage(): Storage | null {
  try {
    // Read-only probe: a full quota must not look like "no storage".
    const s = window.localStorage;
    s.getItem(STORAGE_KEY);
    return s;
  } catch {
    return null;
  }
}
