// Hand-drawn SVG icons (no icon font, no third-party set). All are decorative: labels carry the meaning.
import type { Priority, Status } from "../model";

const STATUS_COLOR: Record<Status, string> = {
  backlog: "var(--st-backlog)",
  todo: "var(--st-todo)",
  in_progress: "var(--st-progress)",
  in_review: "var(--st-review)",
  done: "var(--st-done)",
  canceled: "var(--st-canceled)",
};

const FILL: Partial<Record<Status, number>> = { in_progress: 0.5, in_review: 0.75 };

export function StatusIcon({ status, size = 14 }: { status: Status; size?: number }) {
  const c = STATUS_COLOR[status];
  const r = 5.5;
  return (
    <svg className="ico" width={size} height={size} viewBox="0 0 14 14" aria-hidden="true">
      {status === "backlog" ? (
        <circle cx="7" cy="7" r={r} fill="none" stroke={c} strokeWidth="1.5" strokeDasharray="2 1.6" />
      ) : status === "done" ? (
        <>
          <circle cx="7" cy="7" r="6.25" fill={c} />
          <path d="M4.3 7.2l1.8 1.8 3.6-3.8" fill="none" stroke="var(--bg)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : status === "canceled" ? (
        <>
          <circle cx="7" cy="7" r="6.25" fill={c} />
          <path d="M5 5l4 4M9 5l-4 4" stroke="var(--bg)" strokeWidth="1.5" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="7" cy="7" r={r} fill="none" stroke={c} strokeWidth="1.5" />
          {FILL[status] ? <path d={pie(FILL[status]!)} fill={c} /> : null}
        </>
      )}
    </svg>
  );
}

function pie(frac: number): string {
  const r = 3;
  const a = frac * 2 * Math.PI - Math.PI / 2;
  const x = 7 + r * Math.cos(a);
  const y = 7 + r * Math.sin(a);
  return `M7 7 L7 ${7 - r} A${r} ${r} 0 ${frac > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`;
}

export function PriorityIcon({ priority, size = 14 }: { priority: Priority; size?: number }) {
  if (priority === 1)
    return (
      <svg className="ico" width={size} height={size} viewBox="0 0 14 14" aria-hidden="true">
        <rect x="1" y="1" width="12" height="12" rx="3" fill="var(--urgent)" />
        <path d="M7 3.8v4" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
        <circle cx="7" cy="10.2" r="1" fill="#fff" />
      </svg>
    );
  if (priority === 0)
    return (
      <svg className="ico" width={size} height={size} viewBox="0 0 14 14" aria-hidden="true">
        {[2, 6, 10].map((x) => (
          <rect key={x} x={x} y="6.3" width="2.2" height="1.4" rx=".7" fill="var(--fg-3)" />
        ))}
      </svg>
    );
  const lit = { 2: 3, 3: 2, 4: 1 }[priority];
  return (
    <svg className="ico" width={size} height={size} viewBox="0 0 14 14" aria-hidden="true">
      {[0, 1, 2].map((n) => (
        <rect key={n} x={1.5 + n * 4} y={9 - n * 3} width="3" height={3.5 + n * 3} rx="1" fill={n < lit ? "var(--fg-2)" : "var(--line-2)"} />
      ))}
    </svg>
  );
}

export function Mark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--accent)" />
      <path d="M8 20h4v-8H8zm6 0h4V8h-4zm6 0h4v-5h-4z" fill="#fff" />
    </svg>
  );
}

const paths = {
  list: "M3 4h10M3 8h10M3 12h10",
  board: "M2.5 3h3v10h-3zM6.5 3h3v6h-3zM10.5 3h3v8h-3z",
  search: "M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM10.6 10.6L14 14",
  plus: "M8 3v10M3 8h10",
  filter: "M2 4h12M4.5 8h7M7 12h2",
  undo: "M5 4L2 7l3 3M2.5 7H10a3.5 3.5 0 0 1 0 7H8",
  redo: "M11 4l3 3-3 3M13.5 7H6a3.5 3.5 0 0 0 0 7h2",
  close: "M4 4l8 8M12 4l-8 8",
  keyboard: "M2 4.5h12v7H2zM4.5 7h0M7 7h0M9.5 7h0M12 7h0M5 9.5h6",
  chevron: "M6 4l4 4-4 4",
  user: "M8 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3 14c.6-2.6 2.6-4 5-4s4.4 1.4 5 4",
  tag: "M2.5 2.5h5l6 6-5 5-6-6zM5.2 5.2h0",
  check: "M3.5 8.5l3 3 6-7",
  menu: "M2.5 4h11M2.5 8h11M2.5 12h11",
};

export type IconName = keyof typeof paths;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg className="ico" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <path d={paths[name]} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
