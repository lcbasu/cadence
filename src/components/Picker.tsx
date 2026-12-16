// Type-to-filter option menu used for status, priority, label and assignee. Fully keyboard driven.
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "./icons";

export interface Option {
  id: string;
  label: string;
  icon?: ReactNode;
  checked?: boolean;
  hint?: string;
}

interface Props {
  title: string;
  options: Option[];
  onPick: (id: string) => void;
  onClose: () => void;
  /** Label menus stay open so several labels can be toggled in a row. */
  multi?: boolean;
}

export function Picker({ title, options, onPick, onClose, multi }: Props) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const shown = useMemo(() => options.filter((o) => o.label.toLowerCase().includes(q.trim().toLowerCase())), [options, q]);

  useEffect(() => input.current?.focus(), []);
  useEffect(() => setActive((a) => Math.min(a, Math.max(0, shown.length - 1))), [shown.length]);

  const pick = (o: Option | undefined) => {
    if (!o) return;
    onPick(o.id);
    if (!multi) onClose();
  };

  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="picker pop-in" role="dialog" aria-modal="true" aria-label={title}>
        <div className="picker-head">
          <span className="picker-title">{title}</span>
          <input
            ref={input}
            className="picker-input"
            placeholder="Type to filter…"
            value={q}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={shown[active] ? `${listId}-${shown[active].id}` : undefined}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || (e.ctrlKey && e.key === "n")) {
                e.preventDefault();
                setActive((a) => (a + 1) % Math.max(1, shown.length));
              } else if (e.key === "ArrowUp" || (e.ctrlKey && e.key === "p")) {
                e.preventDefault();
                setActive((a) => (a - 1 + shown.length) % Math.max(1, shown.length));
              } else if (e.key === "Enter") {
                e.preventDefault();
                pick(shown[active]);
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                onClose();
              } else if (!q && /^[1-9]$/.test(e.key)) {
                e.preventDefault();
                pick(shown[Number(e.key) - 1]);
              }
            }}
          />
        </div>
        <ul className="picker-list" role="listbox" id={listId} aria-label={title} aria-multiselectable={multi || undefined}>
          {shown.length === 0 && <li className="picker-empty">No match for “{q}”</li>}
          {shown.map((o, i) => (
            <li
              key={o.id}
              id={`${listId}-${o.id}`}
              role="option"
              aria-selected={multi ? !!o.checked : i === active}
              className={`picker-opt${i === active ? " is-active" : ""}`}
              onMouseMove={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(o);
              }}
            >
              {o.icon}
              <span className="picker-label">{o.label}</span>
              {o.checked && <Icon name="check" size={14} />}
              {!q && i < 9 && <kbd className="picker-num">{i + 1}</kbd>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
