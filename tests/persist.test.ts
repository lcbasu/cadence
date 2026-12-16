import { beforeEach, describe, expect, it } from "vitest";
import { seedWorkspace } from "../src/model";
import { fromStorageEvent, load, save, SCHEMA_VERSION, STORAGE_KEY } from "../src/persist";

class MemStorage implements Storage {
  m = new Map<string, string>();
  quota = Infinity;
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) {
    if (v.length > this.quota) throw new DOMException("full", "QuotaExceededError");
    this.m.set(k, v);
  }
}

let s: MemStorage;
beforeEach(() => (s = new MemStorage()));

describe("persist", () => {
  it("fresh storage yields the seed", () => {
    expect(load(s).kind).toBe("fresh");
    expect(load(null).kind).toBe("fresh");
  });

  it("round-trips a workspace", () => {
    const ws = seedWorkspace();
    ws.issues["i-1"]!.title = "Changed";
    expect(save(s, ws, "tab-a", 5)).toEqual({ ok: true });
    const r = load(s);
    expect(r.kind).toBe("loaded");
    if (r.kind === "loaded") expect(r.workspace.issues["i-1"]!.title).toBe("Changed");
  });

  it("migrates a v1 file (array, no rank) without losing issues", () => {
    const ws = seedWorkspace();
    const v1 = { ...ws, issues: Object.values(ws.issues).map(({ rank: _r, ...rest }) => rest) };
    s.setItem(STORAGE_KEY, JSON.stringify({ v: 1, savedAt: 1, writer: "old", workspace: v1 }));
    const r = load(s);
    expect(r.kind).toBe("loaded");
    if (r.kind === "loaded") {
      expect(r.migratedFrom).toBe(1);
      expect(Object.keys(r.workspace.issues)).toHaveLength(Object.keys(ws.issues).length);
      expect(Object.values(r.workspace.issues).every((i) => typeof i.rank === "number")).toBe(true);
    }
  });

  it("corrupt JSON is backed up, never silently destroyed", () => {
    s.setItem(STORAGE_KEY, "{not json");
    const r = load(s, 42);
    expect(r.kind).toBe("recovered");
    if (r.kind === "recovered") {
      expect(r.backupKey).toBe(`${STORAGE_KEY}:backup:42`);
      expect(s.getItem(r.backupKey)).toBe("{not json");
    }
  });

  it("data from a newer schema is not misread", () => {
    s.setItem(STORAGE_KEY, JSON.stringify({ v: SCHEMA_VERSION + 1, workspace: {} }));
    const r = load(s);
    expect(r.kind).toBe("recovered");
    if (r.kind === "recovered") expect(r.reason).toMatch(/newer version/);
  });

  it("invalid shape is rejected", () => {
    s.setItem(STORAGE_KEY, JSON.stringify({ v: SCHEMA_VERSION, workspace: { key: "X", issues: { a: { id: "a", title: 1 } } } }));
    expect(load(s).kind).toBe("recovered");
  });

  it("reports a full quota instead of throwing", () => {
    s.quota = 10;
    expect(save(s, seedWorkspace(), "t")).toEqual({ ok: false, reason: "quota" });
    expect(save(null, seedWorkspace(), "t")).toEqual({ ok: false, reason: "unavailable" });
  });

  it("storage events: adopts other tabs, ignores own writes and junk", () => {
    const ws = seedWorkspace();
    const raw = JSON.stringify({ v: SCHEMA_VERSION, savedAt: 1, writer: "other", workspace: ws });
    expect(fromStorageEvent(STORAGE_KEY, raw, "me")).toEqual(ws);
    expect(fromStorageEvent(STORAGE_KEY, raw, "other")).toBeNull();
    expect(fromStorageEvent("unrelated", raw, "me")).toBeNull();
    expect(fromStorageEvent(STORAGE_KEY, "garbage", "me")).toBeNull();
  });
});
