import { describe, expect, it } from "vitest";
import { fuzzy, rank, segments } from "../src/fuzzy";
import { chord, isEditable, prettyKeys, Sequencer, SEQUENCE_TIMEOUT_MS } from "../src/keys";

const k = (key: string, o: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) => ({
  key, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...o,
});

describe("chord", () => {
  it("maps Cmd on Mac and Ctrl elsewhere to mod", () => {
    expect(chord(k("k", { metaKey: true }), true)).toBe("mod+k");
    expect(chord(k("k", { ctrlKey: true }), false)).toBe("mod+k");
    expect(chord(k("k", { ctrlKey: true }), true)).toBe("k");
  });
  it("keeps shifted symbols as the symbol and marks shifted letters", () => {
    expect(chord(k("?", { shiftKey: true }), true)).toBe("?");
    expect(chord(k("Z", { metaKey: true, shiftKey: true }), true)).toBe("mod+shift+z");
    expect(chord(k("Enter"), true)).toBe("enter");
    expect(chord(k("X", { shiftKey: true }), true)).toBe("shift+x");
  });
});

describe("Sequencer", () => {
  it("resolves g then b within the timeout", () => {
    const s = new Sequencer(new Set(["g"]));
    expect(s.feed("g", 0)).toBeNull();
    expect(s.waiting).toBe("g");
    expect(s.feed("b", 100)).toBe("g b");
    expect(s.feed("c", 200)).toBe("c");
  });
  it("drops a stale prefix", () => {
    const s = new Sequencer(new Set(["g"]));
    s.feed("g", 0);
    expect(s.feed("j", SEQUENCE_TIMEOUT_MS + 1)).toBe("j");
  });
});

describe("isEditable", () => {
  it("detects inputs and textareas", () => {
    expect(isEditable(document.createElement("input"))).toBe(true);
    expect(isEditable(document.createElement("textarea"))).toBe(true);
    expect(isEditable(document.createElement("div"))).toBe(false);
    expect(isEditable(null)).toBe(false);
  });
});

describe("fuzzy", () => {
  it("matches subsequences and rejects misses", () => {
    expect(fuzzy("brd", "Go to board view")).not.toBeNull();
    expect(fuzzy("xyz", "Go to board view")).toBeNull();
  });
  it("ranks word-start matches first", () => {
    const r = rank("cr", ["Clear all filters", "Create new issue", "Order by created"], (s) => s);
    expect(r[0]!.item).toBe("Create new issue");
  });
  it("segments highlight runs", () => {
    expect(segments("board", [0, 1])).toEqual([{ text: "bo", hit: true }, { text: "ard", hit: false }]);
  });
  it("pretty prints sequences", () => {
    expect(prettyKeys("g b", true)).toEqual(["G", "then", "B"]);
    expect(prettyKeys("mod+k", false)).toEqual(["Ctrl", "K"]);
  });
});
