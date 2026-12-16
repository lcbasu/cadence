// Small subsequence matcher for the command palette: rewards word starts and contiguous runs.

export interface Match {
  score: number;
  /** Indexes into the target that matched, for highlighting. */
  hits: number[];
}

export function fuzzy(query: string, target: string): Match | null {
  const q = query.toLowerCase().replace(/\s+/g, "");
  if (!q) return { score: 0, hits: [] };
  const t = target.toLowerCase();
  const hits: number[] = [];
  let score = 0;
  let ti = 0;
  let run = 0;
  for (const ch of q) {
    const found = t.indexOf(ch, ti);
    if (found === -1) return null;
    const wordStart = found === 0 || /[\s\-_/]/.test(t[found - 1]!);
    run = found === ti && hits.length ? run + 1 : 0;
    score += 1 + (wordStart ? 6 : 0) + run * 3 - Math.min(found - ti, 6) * 0.5;
    hits.push(found);
    ti = found + 1;
  }
  // Prefer shorter targets when scores tie: "Board" beats "Go to board view settings".
  score -= t.length * 0.01;
  return { score, hits };
}

export function rank<T>(query: string, items: T[], text: (t: T) => string, limit = 50): { item: T; match: Match }[] {
  const out: { item: T; match: Match }[] = [];
  for (const item of items) {
    const match = fuzzy(query, text(item));
    if (match) out.push({ item, match });
  }
  return out.sort((a, b) => b.match.score - a.match.score).slice(0, limit);
}

/** Splits text into plain/highlighted runs for the given hit indexes. */
export function segments(text: string, hits: number[]): { text: string; hit: boolean }[] {
  const set = new Set(hits);
  const out: { text: string; hit: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const hit = set.has(i);
    const last = out.at(-1);
    if (last && last.hit === hit) last.text += text[i];
    else out.push({ text: text[i]!, hit });
  }
  return out;
}
