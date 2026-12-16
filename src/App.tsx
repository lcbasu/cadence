import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BoardView } from "./components/BoardView";
import { CreateIssue, type Draft } from "./components/CreateIssue";
import { Detail } from "./components/Detail";
import { Help } from "./components/Help";
import { Icon, Mark, PriorityIcon, StatusIcon } from "./components/icons";
import { ListView } from "./components/ListView";
import { Palette, type Command } from "./components/Palette";
import { Picker, type Option } from "./components/Picker";
import { Avatar } from "./components/bits";
import { chord, isEditable, prettyKeys, Sequencer } from "./keys";
import { PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL, issueKey, type Issue, type Priority, type Status } from "./model";
import { EMPTY_FILTERS, filtersActive, groupByStatus, selectIssues, type Filters, type IssuePatch, type Ordering } from "./store";
import { useWorkspace } from "./useWorkspace";

type View = "list" | "board";
type PickKind = "status" | "priority" | "assignee" | "label";
type Overlay =
  | { kind: "palette" }
  | { kind: "create"; status: Status }
  | { kind: "help" }
  | { kind: "pick"; pick: PickKind; ids: string[] }
  | { kind: "filter"; pick: "status" | "priority" | "assignee" | "label" }
  | null;

interface Toast {
  id: number;
  text: string;
  undo?: boolean;
}

function parseHash(h: string): { view: View; key: string | null } {
  const m = /^#\/(list|board)(?:\/([A-Za-z]+-\d+))?/.exec(h);
  return m ? { view: m[1] as View, key: m[2]?.toUpperCase() ?? null } : { view: "list", key: null };
}

const newId = () => `i-${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;

export function App() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastSeq = useRef(0);
  const toast = useCallback((text: string, undo = false) => {
    const id = ++toastSeq.current;
    setToasts((t) => [...t.slice(-2), { id, text, undo }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), undo ? 6000 : 4000);
  }, []);
  const [announce, setAnnounce] = useState("");

  const { ws, dispatch, canUndo, canRedo, saveState } = useWorkspace(toast);
  const [route, setRoute] = useState(() => parseHash(location.hash));
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [ordering, setOrdering] = useState<Ordering>("manual");
  const [collapsed, setCollapsed] = useState<Set<Status>>(() => new Set(["canceled"]));
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [overlay, setOverlay] = useState<Overlay>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const anchor = useRef<string | null>(null);

  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash));
    window.addEventListener("hashchange", on);
    if (!location.hash) history.replaceState(null, "", "#/list");
    return () => window.removeEventListener("hashchange", on);
  }, []);

  const go = useCallback((view: View, key: string | null = null) => {
    const h = `#/${view}${key ? `/${key}` : ""}`;
    if (location.hash !== h) location.hash = h;
  }, []);

  // ---------- derived ----------
  const issues = useMemo(() => selectIssues(ws, filters, ordering), [ws, filters, ordering]);
  const groups = useMemo(() => groupByStatus(issues), [issues]);
  /** The order j/k walks: what is on screen, top-to-bottom (list) or column by column (board). */
  const visible = useMemo(
    () => STATUSES.flatMap((s) => (route.view === "list" && collapsed.has(s) ? [] : groups[s])),
    [groups, collapsed, route.view],
  );
  const byKey = useMemo(() => new Map(Object.values(ws.issues).map((i) => [issueKey(ws, i), i])), [ws]);
  const openIssue = route.key ? byKey.get(route.key) ?? null : null;
  const keyOf = useCallback((i: Issue) => issueKey(ws, i), [ws]);

  // Keep focus on something that exists and is visible.
  useEffect(() => {
    if (focusedId && !visible.some((i) => i.id === focusedId)) setFocusedId(visible[0]?.id ?? null);
  }, [visible, focusedId]);
  useEffect(() => {
    setSelected((sel) => {
      const keep = new Set([...sel].filter((id) => ws.issues[id]));
      return keep.size === sel.size ? sel : keep;
    });
  }, [ws.issues]);

  // Move DOM focus with the logical focus so screen readers and :focus-visible follow j/k.
  useEffect(() => {
    if (!focusedId || overlay || openIssue) return;
    const el = document.getElementById(`row-${focusedId}`);
    if (el && !isEditable(document.activeElement)) {
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: "nearest" });
    }
  }, [focusedId, overlay, openIssue]);

  useEffect(() => {
    document.title = openIssue ? `${keyOf(openIssue)} ${openIssue.title} · Cadence` : `${route.view === "list" ? "Issues" : "Board"} · Cadence`;
  }, [openIssue, route.view, keyOf]);

  const targets = useCallback((): string[] => {
    if (selected.size) return [...selected];
    if (openIssue) return [openIssue.id];
    return focusedId ? [focusedId] : [];
  }, [selected, openIssue, focusedId]);

  // ---------- actions ----------
  const update = useCallback(
    (ids: string[], patch: IssuePatch, what: string) => {
      if (!ids.length) return;
      try {
        dispatch({ type: "update", ids, patch, now: Date.now() });
        setAnnounce(`${what} for ${ids.length} issue${ids.length > 1 ? "s" : ""}`);
      } catch (e) {
        toast((e as Error).message);
      }
    },
    [dispatch, toast],
  );

  const remove = useCallback(
    (ids: string[]) => {
      if (!ids.length) return;
      const first = ws.issues[ids[0]!];
      const label = ids.length === 1 && first ? keyOf(first) : `${ids.length} issues`;
      const idx = visible.findIndex((i) => i.id === ids[0]);
      dispatch({ type: "delete", ids });
      setSelected(new Set());
      const next = visible.filter((i) => !ids.includes(i.id))[Math.max(0, idx)] ?? null;
      setFocusedId(next?.id ?? null);
      if (openIssue && ids.includes(openIssue.id)) go(route.view);
      toast(`Deleted ${label}`, true);
    },
    [ws.issues, keyOf, visible, dispatch, openIssue, go, route.view, toast],
  );

  const undo = useCallback(() => {
    if (!canUndo) return toast("Nothing to undo");
    dispatch({ type: "undo" });
    setAnnounce("Undone");
  }, [canUndo, dispatch, toast]);
  const redo = useCallback(() => {
    if (!canRedo) return toast("Nothing to redo");
    dispatch({ type: "redo" });
    setAnnounce("Redone");
  }, [canRedo, dispatch, toast]);

  const create = useCallback(
    (d: Draft) => {
      const id = newId();
      try {
        dispatch({ type: "create", id, now: Date.now(), draft: d });
        setFocusedId(id);
        toast(`Created ${ws.key}-${ws.nextNumber}`, true);
      } catch (e) {
        toast((e as Error).message);
      }
    },
    [dispatch, toast, ws.key, ws.nextNumber],
  );

  const shiftStatus = useCallback(
    (dir: 1 | -1) => {
      const ids = targets();
      const first = ids[0] && ws.issues[ids[0]];
      if (!first) return;
      const next = STATUSES[STATUSES.indexOf(first.status) + dir];
      if (next) update(ids, { status: next }, `Moved to ${STATUS_LABEL[next]}`);
    },
    [targets, ws.issues, update],
  );

  const step = useCallback(
    (dir: 1 | -1) => {
      if (!visible.length) return;
      const cur = openIssue?.id ?? focusedId;
      const idx = visible.findIndex((i) => i.id === cur);
      const next = visible[idx === -1 ? 0 : Math.min(visible.length - 1, Math.max(0, idx + dir))]!;
      setFocusedId(next.id);
      if (openIssue) go(route.view, keyOf(next));
    },
    [visible, openIssue, focusedId, go, route.view, keyOf],
  );

  /** Board: left/right jumps to the same position in the neighbouring non-empty column. */
  const stepColumn = useCallback(
    (dir: 1 | -1) => {
      const cur = focusedId ? ws.issues[focusedId] : undefined;
      if (!cur) return step(1);
      const pos = groups[cur.status].findIndex((i) => i.id === cur.id);
      for (let s = STATUSES.indexOf(cur.status) + dir; s >= 0 && s < STATUSES.length; s += dir) {
        const col = groups[STATUSES[s]!];
        if (col.length) return setFocusedId(col[Math.min(pos, col.length - 1)]!.id);
      }
    },
    [focusedId, ws.issues, groups, step],
  );

  const toggleSelect = useCallback(
    (id: string, range: boolean) => {
      setSelected((sel) => {
        const next = new Set(sel);
        if (range && anchor.current) {
          const a = visible.findIndex((i) => i.id === anchor.current);
          const b = visible.findIndex((i) => i.id === id);
          if (a !== -1 && b !== -1) for (const i of visible.slice(Math.min(a, b), Math.max(a, b) + 1)) next.add(i.id);
        } else if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      anchor.current = id;
      setFocusedId(id);
    },
    [visible],
  );

  const openById = useCallback((id: string) => {
    const i = ws.issues[id];
    if (!i) return;
    setFocusedId(id);
    go(route.view, keyOf(i));
  }, [ws.issues, go, route.view, keyOf]);

  const pickFor = useCallback((pick: PickKind, id?: string) => {
    const ids = id ? (selected.has(id) ? [...selected] : [id]) : targets();
    if (!ids.length) return toast("Focus an issue first (j / k)");
    setOverlay({ kind: "pick", pick, ids });
  }, [selected, targets, toast]);
  const pickRow = useCallback((kind: "status" | "priority" | "assignee", id: string) => pickFor(kind, id), [pickFor]);

  const commands: Command[] = useMemo(() => [
    { id: "create", label: "Create new issue", keys: "c", run: () => setOverlay({ kind: "create", status: "todo" }) },
    { id: "list", label: "Go to list view", keys: "g l", run: () => go("list") },
    { id: "board", label: "Go to board view", keys: "g b", run: () => go("board") },
    { id: "search", label: "Search issues", keys: "/", run: () => searchRef.current?.focus() },
    { id: "status", label: "Change status…", keys: "s", run: () => pickFor("status") },
    { id: "priority", label: "Change priority…", keys: "p", run: () => pickFor("priority") },
    { id: "assign", label: "Assign to…", keys: "a", run: () => pickFor("assignee") },
    { id: "label", label: "Toggle label…", keys: "l", run: () => pickFor("label") },
    { id: "undo", label: "Undo last change", keys: "mod+z", run: undo },
    { id: "redo", label: "Redo", keys: "mod+shift+z", run: redo },
    { id: "f-status", label: "Filter by status…", run: () => setOverlay({ kind: "filter", pick: "status" }) },
    { id: "f-priority", label: "Filter by priority…", run: () => setOverlay({ kind: "filter", pick: "priority" }) },
    { id: "f-assignee", label: "Filter by assignee…", run: () => setOverlay({ kind: "filter", pick: "assignee" }) },
    { id: "f-label", label: "Filter by label…", run: () => setOverlay({ kind: "filter", pick: "label" }) },
    { id: "f-clear", label: "Clear all filters", run: () => setFilters(EMPTY_FILTERS) },
    { id: "o-manual", label: "Order by manual rank", run: () => setOrdering("manual") },
    { id: "o-priority", label: "Order by priority", run: () => setOrdering("priority") },
    { id: "o-updated", label: "Order by last updated", run: () => setOrdering("updated") },
    { id: "help", label: "Show keyboard shortcuts", keys: "?", run: () => setOverlay({ kind: "help" }) },
  ], [go, pickFor, undo, redo]);

  // ---------- keyboard ----------
  const seq = useMemo(() => new Sequencer(new Set(["g"])), []);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const handler = useRef<(e: KeyboardEvent) => void>(() => {});
  handler.current = (e: KeyboardEvent) => {
    if (e.isComposing) return;
    const c = chord(e);
    if (c === "mod+k") {
      e.preventDefault();
      setOverlay((o) => (o?.kind === "palette" ? null : { kind: "palette" }));
      return;
    }
    if (overlay) return; // dialogs own the keyboard while open
    const typing = isEditable(e.target);
    if (c === "mod+z" && !typing) return (e.preventDefault(), undo());
    if ((c === "mod+shift+z" || c === "mod+y") && !typing) return (e.preventDefault(), redo());
    if (typing) {
      if (c === "escape" && e.target === searchRef.current) {
        e.preventDefault();
        searchRef.current!.blur();
        if (filters.query) setFilters((f) => ({ ...f, query: "" }));
      } else if ((c === "arrowdown" || c === "enter") && e.target === searchRef.current) {
        e.preventDefault();
        searchRef.current!.blur();
        setFocusedId(visible[0]?.id ?? null);
      }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const b = seq.feed(c, performance.now());
    setPendingKey(seq.waiting);
    if (b === null) return;
    const ok = () => e.preventDefault();
    switch (b) {
      case "g l": return ok(), go("list", route.key);
      case "g b": return ok(), go("board", route.key);
      case "c": return ok(), setOverlay({ kind: "create", status: "todo" });
      case "?": return ok(), setOverlay({ kind: "help" });
      case "/": return ok(), searchRef.current?.focus();
      case "j": case "arrowdown": return ok(), step(1);
      case "k": case "arrowup": return ok(), step(-1);
      case "arrowright": case "arrowleft":
        if (route.view === "board" && !openIssue) return ok(), stepColumn(b === "arrowright" ? 1 : -1);
        return;
      case "enter": case "o":
        if (focusedId && !openIssue) return ok(), openById(focusedId);
        return;
      case "x":
        if (focusedId) return ok(), toggleSelect(focusedId, false);
        return;
      case "shift+x":
        if (focusedId) return ok(), toggleSelect(focusedId, true);
        return;
      case "s": return ok(), pickFor("status");
      case "p": return ok(), pickFor("priority");
      case "a": return ok(), pickFor("assignee");
      case "l": return ok(), pickFor("label");
      case "]": return ok(), shiftStatus(1);
      case "[": return ok(), shiftStatus(-1);
      case "backspace": case "delete":
        return ok(), remove(targets());
      case "escape":
        if (openIssue) return ok(), go(route.view);
        if (selected.size) return ok(), setSelected(new Set());
        if (filtersActive(filters)) return ok(), setFilters(EMPTY_FILTERS);
        return;
    }
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => handler.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  // ---------- pickers ----------
  const pickerOptions = (pick: PickKind, ids: string[]): Option[] => {
    const subject = ids.map((id) => ws.issues[id]).filter((i): i is Issue => !!i);
    const all = <T,>(f: (i: Issue) => T, v: T) => subject.length > 0 && subject.every((i) => f(i) === v);
    switch (pick) {
      case "status": return STATUSES.map((s) => ({ id: s, label: STATUS_LABEL[s], icon: <StatusIcon status={s} />, checked: all((i) => i.status, s) }));
      case "priority": return PRIORITIES.map((p) => ({ id: String(p), label: PRIORITY_LABEL[p], icon: <PriorityIcon priority={p} />, checked: all((i) => i.priority, p) }));
      case "assignee": return [
        { id: "", label: "Unassigned", icon: <Avatar member={undefined} size={18} />, checked: all((i) => i.assigneeId, null) },
        ...ws.members.map((m) => ({ id: m.id, label: m.name, icon: <Avatar member={m} size={18} />, checked: all((i) => i.assigneeId, m.id as string | null) })),
      ];
      case "label": return ws.labels.map((l) => ({ id: l.id, label: l.name, icon: <i className="dot" style={{ background: l.color }} />, checked: subject.length > 0 && subject.every((i) => i.labelIds.includes(l.id)) }));
    }
  };

  const applyPick = (pick: PickKind, ids: string[], v: string) => {
    if (pick === "status") update(ids, { status: v as Status }, `Status set to ${STATUS_LABEL[v as Status]}`);
    else if (pick === "priority") update(ids, { priority: Number(v) as Priority }, `Priority set to ${PRIORITY_LABEL[Number(v) as Priority]}`);
    else if (pick === "assignee") update(ids, { assigneeId: v || null }, "Assignee changed");
    else {
      dispatch({ type: "toggleLabel", ids, labelId: v, now: Date.now() });
      setAnnounce("Label toggled");
    }
  };

  const filterOptions = (pick: "status" | "priority" | "assignee" | "label"): Option[] => {
    switch (pick) {
      case "status": return STATUSES.map((s) => ({ id: s, label: STATUS_LABEL[s], icon: <StatusIcon status={s} />, checked: filters.statuses.includes(s) }));
      case "priority": return PRIORITIES.map((p) => ({ id: String(p), label: PRIORITY_LABEL[p], icon: <PriorityIcon priority={p} />, checked: filters.priorities.includes(p) }));
      case "assignee": return [
        { id: "", label: "Unassigned", icon: <Avatar member={undefined} size={18} />, checked: filters.assigneeIds.includes(null) },
        ...ws.members.map((m) => ({ id: m.id, label: m.name, icon: <Avatar member={m} size={18} />, checked: filters.assigneeIds.includes(m.id) })),
      ];
      case "label": return ws.labels.map((l) => ({ id: l.id, label: l.name, icon: <i className="dot" style={{ background: l.color }} />, checked: filters.labelIds.includes(l.id) }));
    }
  };
  const toggleIn = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const applyFilter = (pick: "status" | "priority" | "assignee" | "label", v: string) =>
    setFilters((f) =>
      pick === "status" ? { ...f, statuses: toggleIn(f.statuses, v as Status) }
      : pick === "priority" ? { ...f, priorities: toggleIn(f.priorities, Number(v) as Priority) }
      : pick === "assignee" ? { ...f, assigneeIds: toggleIn(f.assigneeIds, v || null) }
      : { ...f, labelIds: toggleIn(f.labelIds, v) },
    );

  const chips: { k: string; text: string; clear: () => void }[] = [
    ...filters.statuses.map((s) => ({ k: `s${s}`, text: `Status: ${STATUS_LABEL[s]}`, clear: () => setFilters((f) => ({ ...f, statuses: f.statuses.filter((x) => x !== s) })) })),
    ...filters.priorities.map((p) => ({ k: `p${p}`, text: `Priority: ${PRIORITY_LABEL[p]}`, clear: () => setFilters((f) => ({ ...f, priorities: f.priorities.filter((x) => x !== p) })) })),
    ...filters.assigneeIds.map((a) => ({ k: `a${a}`, text: `Assignee: ${ws.members.find((m) => m.id === a)?.name ?? "Unassigned"}`, clear: () => setFilters((f) => ({ ...f, assigneeIds: f.assigneeIds.filter((x) => x !== a) })) })),
    ...filters.labelIds.map((l) => ({ k: `l${l}`, text: `Label: ${ws.labels.find((x) => x.id === l)?.name ?? l}`, clear: () => setFilters((f) => ({ ...f, labelIds: f.labelIds.filter((x) => x !== l) })) })),
  ];

  const total = Object.keys(ws.issues).length;
  const position = openIssue ? { index: Math.max(0, visible.findIndex((i) => i.id === openIssue.id)), total: visible.length } : { index: 0, total: 0 };

  return (
    <div className={`app${openIssue ? " has-detail" : ""}`}>
      <a className="skip" href="#main">Skip to issues</a>
      <nav className="side" aria-label="Workspace">
        <div className="brand"><Mark /><span>Cadence</span></div>
        <button className="btn btn-primary new-btn" onClick={() => setOverlay({ kind: "create", status: "todo" })}>
          <Icon name="plus" size={14} /> <span className="new-label">New issue</span><kbd>C</kbd>
        </button>
        <button className="side-link side-search" onClick={() => setOverlay({ kind: "palette" })}>
          <Icon name="search" size={15} /><span>Command</span><span className="kbds">{prettyKeys("mod+k").map((k) => <kbd key={k}>{k}</kbd>)}</span>
        </button>
        <a className={`side-link${route.view === "list" ? " is-on" : ""}`} href="#/list" aria-current={route.view === "list" ? "page" : undefined}>
          <Icon name="list" size={15} /><span>Issues</span><span className="side-count">{total}</span>
        </a>
        <a className={`side-link${route.view === "board" ? " is-on" : ""}`} href="#/board" aria-current={route.view === "board" ? "page" : undefined}>
          <Icon name="board" size={15} /><span>Board</span>
        </a>
        <div className="side-spacer" />
        <button className="side-link side-help" onClick={() => setOverlay({ kind: "help" })}><Icon name="keyboard" size={15} /><span>Shortcuts</span><kbd>?</kbd></button>
        <p className="study-badge">
          Clone Hackathon study build · clean-room, original design · not affiliated with any product
        </p>
      </nav>

      <main id="main" className="main" aria-label={route.view === "list" ? "Issue list" : "Issue board"}>
        <header className="topbar">
          <h1 className="view-title">{route.view === "list" ? "All issues" : "Board"}</h1>
          <div className="search">
            <Icon name="search" size={14} />
            <label htmlFor="search" className="sr-only">Search issues</label>
            <input id="search" ref={searchRef} type="search" placeholder="Search…" autoComplete="off" spellCheck={false}
              value={filters.query} onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))} />
            {!filters.query && <kbd>/</kbd>}
          </div>
          <div className="tools">
            <div className="filter-menu">
              <Icon name="filter" size={14} />
              <label htmlFor="filter-pick" className="sr-only">Add filter</label>
              <select id="filter-pick" value="" onChange={(e) => e.target.value && setOverlay({ kind: "filter", pick: e.target.value as "status" })}>
                <option value="">Filter</option>
                <option value="status">Status</option>
                <option value="priority">Priority</option>
                <option value="assignee">Assignee</option>
                <option value="label">Label</option>
              </select>
            </div>
            <label htmlFor="ordering" className="sr-only">Ordering</label>
            <select id="ordering" className="plain-select" value={ordering} onChange={(e) => setOrdering(e.target.value as Ordering)}>
              <option value="manual">Manual</option>
              <option value="priority">Priority</option>
              <option value="updated">Updated</option>
              <option value="created">Created</option>
            </select>
            <button className="icon-btn" aria-label="Undo" title="Undo (⌘Z)" disabled={!canUndo} onClick={undo}><Icon name="undo" /></button>
            <button className="icon-btn" aria-label="Redo" title="Redo (⌘⇧Z)" disabled={!canRedo} onClick={redo}><Icon name="redo" /></button>
            <span className={`save save-${saveState}`} role="status">
              {saveState === "saved" ? "Saved" : saveState === "quota" ? "Storage full: changes kept in this tab only" : "Storage off: changes last until you close the tab"}
            </span>
          </div>
        </header>

        {chips.length > 0 && (
          <div className="chips-bar" aria-label="Active filters">
            {chips.map((c) => (
              <button key={c.k} className="chip is-on" onClick={c.clear} aria-label={`Remove filter ${c.text}`}>{c.text}<Icon name="close" size={12} /></button>
            ))}
            <button className="chip-clear" onClick={() => setFilters((f) => ({ ...EMPTY_FILTERS, query: f.query }))}>Clear</button>
          </div>
        )}

        {selected.size > 0 && (
          <div className="bulk" role="toolbar" aria-label={`${selected.size} selected`}>
            <span className="bulk-n">{selected.size} selected</span>
            <button className="btn btn-ghost" onClick={() => pickFor("status")}>Status <kbd>S</kbd></button>
            <button className="btn btn-ghost" onClick={() => pickFor("priority")}>Priority <kbd>P</kbd></button>
            <button className="btn btn-ghost" onClick={() => pickFor("assignee")}>Assign <kbd>A</kbd></button>
            <button className="btn btn-ghost" onClick={() => pickFor("label")}>Label <kbd>L</kbd></button>
            <button className="btn btn-ghost danger" onClick={() => remove([...selected])}>Delete <kbd>⌫</kbd></button>
            <button className="icon-btn" aria-label="Clear selection" onClick={() => setSelected(new Set())}><Icon name="close" /></button>
          </div>
        )}

        <div className="content">
          {total === 0 ? (
            <Empty title="No issues yet" body="Create the first one. Everything you add stays in this browser." action={{ label: "Create issue", keys: "c", run: () => setOverlay({ kind: "create", status: "todo" }) }} />
          ) : issues.length === 0 ? (
            <Empty title="No issues match" body={filters.query ? `Nothing matches “${filters.query}” with these filters.` : "No issues match these filters."} action={{ label: "Clear filters", keys: "esc", run: () => setFilters(EMPTY_FILTERS) }} />
          ) : route.view === "list" ? (
            <ListView ws={ws} groups={groups} collapsed={collapsed} focusedId={focusedId} selected={selected} query={filters.query}
              onToggleGroup={(s) => setCollapsed((c) => { const n = new Set(c); if (n.has(s)) n.delete(s); else n.add(s); return n; })}
              onFocus={setFocusedId} onOpen={openById} onToggleSelect={toggleSelect}
              onCreateIn={(s) => setOverlay({ kind: "create", status: s })} onPick={pickRow} />
          ) : (
            <BoardView ws={ws} groups={groups} focusedId={focusedId} selected={selected} query={filters.query} manual={ordering === "manual"}
              onFocus={setFocusedId} onOpen={openById}
              onMove={(id, status, beforeId) => { dispatch({ type: "move", id, status, beforeId, now: Date.now() }); setAnnounce(`Moved to ${STATUS_LABEL[status]}`); }}
              onCreateIn={(s) => setOverlay({ kind: "create", status: s })} />
          )}
        </div>
        {pendingKey && <div className="pending-key" aria-hidden="true"><kbd>{pendingKey.toUpperCase()}</kbd> then L list · B board</div>}
      </main>

      {route.key && !openIssue && (
        <aside className="detail slide-in" aria-label="Issue not found">
          <div className="detail-bar"><span className="crumb strong">{route.key}</span><button className="icon-btn" aria-label="Close" onClick={() => go(route.view)}><Icon name="close" /></button></div>
          <Empty title="Issue not found" body={`${route.key} was deleted or never existed.`} action={{ label: "Back to issues", keys: "esc", run: () => go(route.view) }} />
        </aside>
      )}
      {openIssue && (
        <Detail ws={ws} issue={openIssue} position={position} onClose={() => go(route.view)}
          onUpdate={(patch) => update([openIssue.id], patch, "Saved")}
          onPick={(k) => setOverlay({ kind: "pick", pick: k, ids: [openIssue.id] })}
          onDelete={() => remove([openIssue.id])} onStep={step} />
      )}

      {overlay?.kind === "palette" && (
        <Palette commands={commands} issues={Object.values(ws.issues)} issueKey={keyOf} onOpenIssue={(i) => openById(i.id)} onClose={() => setOverlay(null)} />
      )}
      {overlay?.kind === "create" && <CreateIssue ws={ws} defaultStatus={overlay.status} onCreate={create} onClose={() => setOverlay(null)} />}
      {overlay?.kind === "help" && <Help onClose={() => setOverlay(null)} />}
      {overlay?.kind === "pick" && (
        <Picker
          title={`${{ status: "Status", priority: "Priority", assignee: "Assign to", label: "Labels" }[overlay.pick]}${overlay.ids.length > 1 ? ` · ${overlay.ids.length} issues` : ""}`}
          options={pickerOptions(overlay.pick, overlay.ids)} multi={overlay.pick === "label"}
          onPick={(v) => applyPick(overlay.pick, overlay.ids, v)} onClose={() => setOverlay(null)} />
      )}
      {overlay?.kind === "filter" && (
        <Picker title={`Filter by ${overlay.pick}`} options={filterOptions(overlay.pick)} multi onPick={(v) => applyFilter(overlay.pick, v)} onClose={() => setOverlay(null)} />
      )}

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast pop-in">
            <span>{t.text}</span>
            {t.undo && <button className="toast-undo" onClick={() => { undo(); setToasts((x) => x.filter((y) => y.id !== t.id)); }}>Undo <kbd>{prettyKeys("mod+z").join("")}</kbd></button>}
          </div>
        ))}
      </div>
      <div className="sr-only" aria-live="polite">{announce}</div>

      <nav className="tabbar" aria-label="Views">
        <a href="#/list" className={route.view === "list" ? "is-on" : ""}><Icon name="list" /><span>Issues</span></a>
        <a href="#/board" className={route.view === "board" ? "is-on" : ""}><Icon name="board" /><span>Board</span></a>
        <button onClick={() => setOverlay({ kind: "palette" })}><Icon name="search" /><span>Search</span></button>
        <button className="tab-new" onClick={() => setOverlay({ kind: "create", status: "todo" })} aria-label="New issue"><Icon name="plus" /></button>
      </nav>
    </div>
  );
}

function Empty({ title, body, action }: { title: string; body: string; action: { label: string; keys: string; run: () => void } }) {
  return (
    <div className="empty" role="status">
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
        <rect x="10" y="14" width="44" height="36" rx="8" fill="none" stroke="var(--line-2)" strokeWidth="2" />
        <path d="M18 26h20M18 34h28M18 42h14" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <h2>{title}</h2>
      <p>{body}</p>
      <button className="btn btn-primary" onClick={action.run}>{action.label} <kbd>{prettyKeys(action.keys).join(" ")}</kbd></button>
    </div>
  );
}
