import { describe, expect, it } from "vitest";
import { seedWorkspace, TITLE_MAX } from "../src/model";
import { EMPTY_FILTERS, groupByStatus, historyReduce, HISTORY_LIMIT, reduce, selectIssues, ValidationError, type History } from "../src/store";

const ws = seedWorkspace();
const T = 1_800_000_000_000;

describe("reduce", () => {
  it("creates with the next number, trimmed title and a rank at the column end", () => {
    const next = reduce(ws, { type: "create", id: "n1", now: T, draft: { title: "  New   thing ", status: "todo" } });
    const i = next.issues.n1!;
    expect(i.title).toBe("New thing");
    expect(i.number).toBe(ws.nextNumber);
    expect(next.nextNumber).toBe(ws.nextNumber + 1);
    const todoRanks = Object.values(ws.issues).filter((x) => x.status === "todo").map((x) => x.rank);
    expect(i.rank).toBe(Math.max(...todoRanks) + 1);
  });

  it("rejects empty and over-long titles", () => {
    expect(() => reduce(ws, { type: "create", id: "n", now: T, draft: { title: "   " } })).toThrow(ValidationError);
    expect(() => reduce(ws, { type: "create", id: "n", now: T, draft: { title: "x".repeat(TITLE_MAX + 1) } })).toThrow(/under 200/);
  });

  it("rejects unknown status, priority and assignee", () => {
    expect(() => reduce(ws, { type: "update", ids: ["i-1"], patch: { status: "nope" as never }, now: T })).toThrow();
    expect(() => reduce(ws, { type: "update", ids: ["i-1"], patch: { priority: 9 as never }, now: T })).toThrow();
    expect(() => reduce(ws, { type: "update", ids: ["i-1"], patch: { assigneeId: "ghost" }, now: T })).toThrow();
  });

  it("returns the same object for a no-op update so history skips it", () => {
    const cur = ws.issues["i-1"]!;
    expect(reduce(ws, { type: "update", ids: ["i-1"], patch: { status: cur.status }, now: T })).toBe(ws);
    expect(reduce(ws, { type: "update", ids: ["missing"], patch: { priority: 1 }, now: T })).toBe(ws);
  });

  it("bulk-updates several issues and stamps updatedAt", () => {
    const next = reduce(ws, { type: "update", ids: ["i-1", "i-2"], patch: { priority: 4 }, now: T });
    expect(next.issues["i-1"]!.priority).toBe(4);
    expect(next.issues["i-2"]!.updatedAt).toBe(T);
    expect(next.issues["i-3"]).toBe(ws.issues["i-3"]);
  });

  it("toggleLabel adds to all unless all already have it", () => {
    const a = reduce(ws, { type: "toggleLabel", ids: ["i-1", "i-2"], labelId: "l-a11y", now: T });
    expect(a.issues["i-1"]!.labelIds).toContain("l-a11y");
    expect(a.issues["i-2"]!.labelIds).toContain("l-a11y");
    const b = reduce(a, { type: "toggleLabel", ids: ["i-1", "i-2"], labelId: "l-a11y", now: T });
    expect(b.issues["i-1"]!.labelIds).not.toContain("l-a11y");
  });

  it("move inserts between neighbours with a fractional rank", () => {
    const col = selectIssues(ws, { ...EMPTY_FILTERS, statuses: ["todo"] });
    const [first, second] = col;
    const moved = reduce(ws, { type: "move", id: "i-1", status: "todo", beforeId: second!.id, now: T });
    const after = selectIssues(moved, { ...EMPTY_FILTERS, statuses: ["todo"] }).map((i) => i.id);
    expect(after.slice(0, 3)).toEqual([first!.id, "i-1", second!.id]);
    expect(moved.issues["i-1"]!.status).toBe("todo");
  });

  it("move to the end of a column and to the top", () => {
    const end = reduce(ws, { type: "move", id: "i-1", status: "done", beforeId: null, now: T });
    expect(selectIssues(end, { ...EMPTY_FILTERS, statuses: ["done"] }).at(-1)!.id).toBe("i-1");
    const top = selectIssues(ws, { ...EMPTY_FILTERS, statuses: ["done"] })[0]!;
    const start = reduce(ws, { type: "move", id: "i-1", status: "done", beforeId: top.id, now: T });
    expect(selectIssues(start, { ...EMPTY_FILTERS, statuses: ["done"] })[0]!.id).toBe("i-1");
  });

  it("delete removes and ignores unknown ids", () => {
    const next = reduce(ws, { type: "delete", ids: ["i-1", "zzz"] });
    expect(next.issues["i-1"]).toBeUndefined();
    expect(reduce(ws, { type: "delete", ids: ["zzz"] })).toBe(ws);
  });
});

describe("history", () => {
  const h0: History = { past: [], present: ws, future: [] };

  it("undo restores a deleted issue exactly, redo deletes it again", () => {
    const h1 = historyReduce(h0, { type: "delete", ids: ["i-5"] });
    const h2 = historyReduce(h1, { type: "undo" });
    expect(h2.present.issues["i-5"]).toEqual(ws.issues["i-5"]);
    const h3 = historyReduce(h2, { type: "redo" });
    expect(h3.present.issues["i-5"]).toBeUndefined();
  });

  it("a new change clears the redo stack; no-ops are not recorded", () => {
    const h1 = historyReduce(h0, { type: "update", ids: ["i-1"], patch: { priority: 4 }, now: T });
    const h2 = historyReduce(h1, { type: "undo" });
    const h3 = historyReduce(h2, { type: "update", ids: ["i-2"], patch: { priority: 4 }, now: T });
    expect(h3.future).toHaveLength(0);
    expect(historyReduce(h3, { type: "update", ids: ["i-2"], patch: { priority: 4 }, now: T })).toBe(h3);
  });

  it("undo/redo at the edges are no-ops", () => {
    expect(historyReduce(h0, { type: "undo" })).toBe(h0);
    expect(historyReduce(h0, { type: "redo" })).toBe(h0);
  });

  it("caps history length", () => {
    let h = h0;
    for (let n = 0; n < HISTORY_LIMIT + 20; n++) h = historyReduce(h, { type: "update", ids: ["i-1"], patch: { title: `T ${n}` }, now: T + n });
    expect(h.past).toHaveLength(HISTORY_LIMIT);
  });

  it("external replaces state and clears both stacks", () => {
    const h1 = historyReduce(h0, { type: "delete", ids: ["i-1"] });
    const h2 = historyReduce(h1, { type: "external", workspace: ws });
    expect(h2).toEqual({ past: [], present: ws, future: [] });
  });
});

describe("selectIssues", () => {
  it("search matches key, title and description, all words required", () => {
    expect(selectIssues(ws, { ...EMPTY_FILTERS, query: "cad-3" }).map((i) => i.id)).toEqual(["i-3"]);
    expect(selectIssues(ws, { ...EMPTY_FILTERS, query: "palette 50" }).map((i) => i.id)).toEqual(["i-1"]);
    expect(selectIssues(ws, { ...EMPTY_FILTERS, query: "mid-range" }).map((i) => i.id)).toEqual(["i-1"]);
    expect(selectIssues(ws, { ...EMPTY_FILTERS, query: "palette zebra" })).toHaveLength(0);
  });

  it("combines filters with AND across fields and OR within a field", () => {
    const r = selectIssues(ws, { ...EMPTY_FILTERS, statuses: ["todo", "done"], priorities: [2] });
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((i) => ["todo", "done"].includes(i.status) && i.priority === 2)).toBe(true);
    expect(selectIssues(ws, { ...EMPTY_FILTERS, assigneeIds: [null] }).every((i) => i.assigneeId === null)).toBe(true);
  });

  it("priority ordering puts urgent first and no-priority last", () => {
    const r = selectIssues(ws, EMPTY_FILTERS, "priority");
    expect(r[0]!.priority).toBe(1);
    expect(r.at(-1)!.priority).toBe(0);
  });

  it("groups by status preserving order", () => {
    const g = groupByStatus(selectIssues(ws, EMPTY_FILTERS));
    expect(Object.values(g).flat()).toHaveLength(Object.keys(ws.issues).length);
  });
});
