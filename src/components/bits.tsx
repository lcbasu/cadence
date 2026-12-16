import type { Issue, Member, Workspace } from "../model";

export function Avatar({ member, size = 20 }: { member: Member | undefined; size?: number }) {
  if (!member)
    return (
      <span className="avatar avatar-none" style={{ width: size, height: size }} title="Unassigned">
        <svg width={size - 6} height={size - 6} viewBox="0 0 16 16" aria-hidden="true"><path d="M8 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3 14c.6-2.6 2.6-4 5-4s4.4 1.4 5 4" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
        <span className="sr-only">Unassigned</span>
      </span>
    );
  return (
    <span className="avatar" style={{ width: size, height: size, background: member.color, fontSize: size * 0.42 }} title={member.name}>
      <span aria-hidden="true">{member.initials}</span>
      <span className="sr-only">{member.name}</span>
    </span>
  );
}

export function Labels({ ws, issue, max = 3 }: { ws: Workspace; issue: Issue; max?: number }) {
  const labels = issue.labelIds.map((id) => ws.labels.find((l) => l.id === id)).filter(Boolean);
  if (!labels.length) return null;
  return (
    <span className="labels">
      {labels.slice(0, max).map((l) => (
        <span key={l!.id} className="label-pill"><i className="dot" style={{ background: l!.color }} />{l!.name}</span>
      ))}
      {labels.length > max && <span className="label-pill">+{labels.length - max}</span>}
    </span>
  );
}

/** Highlights each search word inside text (case-insensitive), escaping nothing: React renders text safely. */
export function Highlight({ text, query }: { text: string; query: string }) {
  const words = query.trim().split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length) return <>{text}</>;
  const parts = text.split(new RegExp(`(${words.join("|")})`, "ig"));
  return <>{parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p))}</>;
}

const fmt = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });
export const shortDate = (t: number) => fmt.format(t);

export function relTime(t: number, now = Date.now()): string {
  const s = Math.round((now - t) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return shortDate(t);
}
