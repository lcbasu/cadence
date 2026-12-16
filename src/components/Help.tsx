import { useEffect, useRef } from "react";
import { prettyKeys, SHORTCUTS, type ShortcutDoc } from "../keys";
import { Icon } from "./icons";

const GROUPS: ShortcutDoc["group"][] = ["General", "Issues", "Navigate", "Views"];

export function Help({ onClose }: { onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus(), []);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="help pop-in"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-h"
        onKeyDown={(e) => {
          if (e.key === "Escape" || e.key === "?") {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }
        }}
      >
        <div className="help-head">
          <h2 id="help-h">Keyboard shortcuts</h2>
          <button ref={close} className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>
        <div className="help-grid">
          {GROUPS.map((g) => (
            <section key={g}>
              <h3>{g}</h3>
              <dl>
                {SHORTCUTS.filter((s) => s.group === g).map((s) => (
                  <div key={s.keys} className="help-row">
                    <dt>{s.label}</dt>
                    <dd className="kbds">{prettyKeys(s.keys).map((k, i) => (k === "then" ? <span key={i} className="then">then</span> : <kbd key={i}>{k}</kbd>))}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
