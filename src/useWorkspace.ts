// Owns history + persistence + cross-tab sync. Components only ever see `ws` and `dispatch`.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { fromStorageEvent, load, safeStorage, save, type LoadResult } from "./persist";
import { historyReduce, type HistoryAction } from "./store";

export type SaveState = "saved" | "quota" | "unavailable";

const writer = Math.random().toString(36).slice(2, 10);

export function useWorkspace(onNotice: (text: string) => void) {
  const storage = useMemo(safeStorage, []);
  const initial = useRef<LoadResult | null>(null);
  if (!initial.current) initial.current = load(storage);
  const [h, dispatchRaw] = useReducer(historyReduce, null, () => ({ past: [], present: initial.current!.workspace, future: [] }));
  const [saveState, setSaveState] = useState<SaveState>(storage ? "saved" : "unavailable");
  // A workspace object that must not be written back: the one just loaded, or one adopted from another tab.
  const skipSave = useRef<unknown>(initial.current.kind === "recovered" ? null : initial.current.workspace);
  const noticeRef = useRef(onNotice);
  noticeRef.current = onNotice;

  useEffect(() => {
    const r = initial.current!;
    if (r.kind === "recovered") noticeRef.current(`Saved data could not be read (${r.reason}). A backup was kept and a fresh workspace loaded.`);
    if (r.kind === "loaded" && r.migratedFrom) noticeRef.current(`Upgraded your saved workspace from v${r.migratedFrom}.`);
  }, []);

  // Persist after every committed change.
  useEffect(() => {
    if (h.present === skipSave.current) return;
    const res = save(storage, h.present, writer);
    setSaveState(res.ok ? "saved" : res.reason);
  }, [h.present, storage]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      const ws = fromStorageEvent(e.key, e.newValue, writer);
      if (ws) {
        skipSave.current = ws; // adopting another tab's write must not echo it back
        dispatchRaw({ type: "external", workspace: ws });
        noticeRef.current("Updated from another tab.");
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const dispatch = useCallback((a: HistoryAction) => dispatchRaw(a), []);
  return { ws: h.present, canUndo: h.past.length > 0, canRedo: h.future.length > 0, dispatch, saveState };
}
