// Keyboard shortcut engine: single keys, modifier chords ("mod+k") and two-key sequences ("g b").
// Pure and DOM-light so it is unit-tested without a browser.

export const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

export interface KeyLike {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

/** Normalises an event to "mod+shift+z", "?", "enter", "g" … ("mod" is Cmd on Mac, Ctrl elsewhere). */
export function chord(e: KeyLike, mac = isMac()): string {
  const parts: string[] = [];
  const mod = mac ? e.metaKey : e.ctrlKey;
  if (mod) parts.push("mod");
  if (e.altKey) parts.push("alt");
  let key = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
  if (key === " ") key = "space";
  // Shift is implied for printable symbols ("?" already means shift+/), explicit for letters with mod.
  if (e.shiftKey && (mod || key.length > 1 || /[a-z]/.test(key))) parts.push("shift");
  parts.push(key);
  return parts.join("+");
}

export function isEditable(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable === true;
}

export const SEQUENCE_TIMEOUT_MS = 1200;

/** Tracks a pending sequence prefix ("g") and resolves the next key against a binding table. */
export class Sequencer {
  private pending: { key: string; at: number } | null = null;
  constructor(private readonly prefixes: Set<string>) {}

  /** Returns the binding id to look up ("g b", "c", "mod+k"), or null while a prefix waits. */
  feed(key: string, now: number): string | null {
    if (this.pending && now - this.pending.at <= SEQUENCE_TIMEOUT_MS) {
      const combo = `${this.pending.key} ${key}`;
      this.pending = null;
      return combo;
    }
    this.pending = null;
    if (this.prefixes.has(key)) {
      this.pending = { key, at: now };
      return null;
    }
    return key;
  }

  get waiting() {
    return this.pending?.key ?? null;
  }

  reset() {
    this.pending = null;
  }
}

export interface ShortcutDoc {
  keys: string;
  label: string;
  group: "Navigate" | "Issues" | "Views" | "General";
}

export const SHORTCUTS: ShortcutDoc[] = [
  { keys: "mod+k", label: "Command palette", group: "General" },
  { keys: "?", label: "Keyboard shortcuts", group: "General" },
  { keys: "mod+z", label: "Undo", group: "General" },
  { keys: "mod+shift+z", label: "Redo", group: "General" },
  { keys: "/", label: "Search issues", group: "General" },
  { keys: "c", label: "Create issue", group: "Issues" },
  { keys: "s", label: "Set status", group: "Issues" },
  { keys: "p", label: "Set priority", group: "Issues" },
  { keys: "l", label: "Toggle label", group: "Issues" },
  { keys: "a", label: "Assign", group: "Issues" },
  { keys: "x", label: "Select issue", group: "Issues" },
  { keys: "backspace", label: "Delete (undoable)", group: "Issues" },
  { keys: "j", label: "Next issue", group: "Navigate" },
  { keys: "k", label: "Previous issue", group: "Navigate" },
  { keys: "enter", label: "Open issue", group: "Navigate" },
  { keys: "esc", label: "Close, clear selection", group: "Navigate" },
  { keys: "g l", label: "Go to list", group: "Views" },
  { keys: "g b", label: "Go to board", group: "Views" },
  { keys: "]", label: "Move to next status", group: "Issues" },
  { keys: "[", label: "Move to previous status", group: "Issues" },
];

export function prettyKeys(keys: string, mac = isMac()): string[] {
  return keys.split(" ").flatMap((step, i) => {
    const parts = step.split("+").map((p) =>
      p === "mod" ? (mac ? "⌘" : "Ctrl") : p === "shift" ? "⇧" : p === "alt" ? (mac ? "⌥" : "Alt") : p === "enter" ? "↵" : p === "backspace" ? "⌫" : p === "esc" ? "Esc" : p.toUpperCase(),
    );
    return i ? ["then", ...parts] : parts;
  });
}
