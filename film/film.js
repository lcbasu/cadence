// Cadence film. Every frame is a pure function of t (seconds): window.seek(t) sets the whole stage.
// Product footage = real screenshots of the production build (capture/capture.mjs). Beats are timed from the
// measured voice (vo/durations.js, vo/words.js). window.TIMELINE / EVENTS drive audio.py and mix.py.
// Structure adapted from the Leapfrog film.
(function () {
  const $ = (id) => document.getElementById(id);
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const out = (x) => 1 - Math.pow(1 - clamp(x), 3);
  const seg = (u, a, b) => ease((u - a) / (b - a));
  const segO = (u, a, b) => out((u - a) / (b - a));
  const css = (el, o) => { for (const k in o) el.style[k] = o[k]; };
  const show = (el, p, dy = 18) => css(el, { opacity: p, transform: `translateY(${(1 - p) * dy}px)` });

  const W = window.WORDS, D = window.DUR;
  const ORDER = ["hook", "create", "triage", "palette", "board", "undo", "proof", "close"];
  const GAP = 0.45, LEAD = 0.3;
  const TAIL = { hook: 0.4, create: 0.6, triage: 0.6, palette: 0.6, board: 0.6, undo: 0.6, proof: 0.8, close: 2.8 };
  const T = {}; let acc = 0.3;
  for (const id of ORDER) { const len = D[id] + GAP + (TAIL[id] || 0); T[id] = { start: acc, voice: acc + LEAD, len }; acc += len; }
  const TOTAL = +acc.toFixed(3);
  const EVENTS = [];
  const ev = (t, type, o = {}) => EVENTS.push({ t: +t.toFixed(3), type, ...o });
  const w = (id, k, end = false) => { const ws = W[id]; const x = ws[k < 0 ? ws.length + k : k]; return T[id].voice + (end ? x[2] : x[1]); };
  const wf = (id, word, from = 0) => {
    const ws = W[id]; const k = ws.findIndex((x, i) => i >= from && x[0].toLowerCase().replace(/[^a-z0-9\[\]]/g, "").startsWith(word));
    if (k === -1) console.warn("word not found", id, word);
    return w(id, Math.max(0, k));
  };
  const wi = (id, word) => W[id].findIndex((x) => x[0].toLowerCase().replace(/[^a-z0-9]/g, "").startsWith(word));

  window.TIMELINE = { order: ORDER, beats: ORDER, T, total: TOTAL, duck: [] };
  window.EVENTS = EVENTS; window.DIEGETIC = [];

  const FADE = 0.5, WIN = {};
  ORDER.forEach((id, i) => { WIN["s-" + id] = [i ? T[id].start : -1, i < ORDER.length - 1 ? T[ORDER[i + 1]].start + FADE + 0.05 : TOTAL + 2]; });
  for (const id in WIN) if (id !== "s-hook") ev(WIN[id][0] - 0.05, "whoosh", { v: 0.4 });

  // ---------- product scenes: shots + keycaps ----------
  // Each shot: image, when it appears, and the keys pressed to get there (shown as keycaps, one click each).
  const S = {
    create: [
      { img: "c0", at: () => T.create.start },
      { img: "c1", at: () => wf("create", "c"), keys: ["C"] },
      { img: "c2", at: () => wf("create", "type") + 0.2, label: "type a title" },
      { img: "c3", at: () => wf("create", "command"), keys: ["⌘", "↵"] },
    ],
    triage: [
      { img: "t0", at: () => wf("triage", "j"), keys: ["J"] },
      { img: "t1", at: () => wf("triage", "s"), keys: ["S"] },
      { img: "t2", at: () => wf("triage", "status"), keys: ["3"], label: "In Progress" },
      { img: "t3", at: () => wf("triage", "select"), keys: ["X", "J", "X"] },
      { img: "t4", at: () => wf("triage", "change"), keys: ["P"] },
      { img: "t5", at: () => wf("triage", "once") - 0.1, keys: ["↵"], label: "Urgent" },
    ],
    palette: [
      { img: "p0", at: () => wf("palette", "command"), keys: ["⌘", "K"] },
      { img: "p1", at: () => wf("palette", "few"), label: "fuzzy: “new iss”" },
    ],
    board: [
      { img: "b0", at: () => T.board.start },
      { img: "b1", at: () => wf("board", "bracket"), keys: ["]"] },
      { img: "b2", at: () => wf("board", "along"), keys: ["]"] },
    ],
    undo: [
      { img: "u0", at: () => T.undo.start },
      { img: "u1", at: () => wf("undo", "undoable"), keys: ["⌫"] },
      { img: "u2", at: () => wf("undo", "delete"), keys: ["⌘", "Z"] },
    ],
  };
  const SC = {};
  for (const id in S) {
    const sec = $("s-" + id);
    sec.insertAdjacentHTML("beforeend", `<div class="win"><div class="bar"><i></i><i></i><i></i><span>cadence-clone.pages.dev</span></div><div class="vp"></div></div><div class="keys"></div>`);
    const vp = sec.querySelector(".vp"), keys = sec.querySelector(".keys");
    const shots = S[id].map((s) => {
      const img = new Image(); img.src = `capture/shots/${s.img}.png`; vp.appendChild(img);
      return { ...s, el: img, t: s.at() };
    });
    shots.forEach((s, i) => {
      s.end = i < shots.length - 1 ? shots[i + 1].t : T[id].start + T[id].len + 1;
      if (s.keys) s.keys.forEach((_, k) => ev(s.t - 0.12 + k * 0.11, "click"));
      if (["c3", "t5", "u2"].includes(s.img)) ev(s.t + 0.15, "pop");
    });
    SC[id] = { sec, keys, shots, win: sec.querySelector(".win") };
  }

  function product(id, t) {
    const { keys, shots, win, sec } = SC[id];
    const u = t - T[id].start;
    show(sec.querySelector(".head"), segO(u, 0.05, 0.6), 16);
    const m = segO(u, 0, 0.7);
    css(win, { opacity: m, transform: `translateY(${(1 - m) * 40}px) scale(${1 + 0.012 * clamp(u / 8)})` });
    let cur = null;
    shots.forEach((s, i) => {
      const a = i === 0 ? Math.min(s.t, T[id].start) - 1 : s.t;
      const p = i === 0 ? 1 : seg(t, a - 0.08, a + 0.18);
      const next = shots[i + 1];
      const gone = next ? seg(t, next.t - 0.08, next.t + 0.18) : 0;
      s.el.style.opacity = t < a - 0.08 ? 0 : (i === 0 ? 1 : p) * (next ? 1 : 1);
      if (next && gone >= 1) s.el.style.opacity = 0;
      if (t >= a - 0.08) cur = s;
    });
    // keycaps: the keys of the latest shot that has any, for ~1.6 s
    const k = [...shots].reverse().find((s) => (s.keys || s.label) && t >= s.t - 0.15 && t < Math.min(s.end, s.t + 1.8));
    const sig = k ? k.img : "";
    if (keys.dataset.sig !== sig) {
      keys.dataset.sig = sig;
      keys.innerHTML = k ? (k.keys || []).map((x) => `<span class="keycap">${x}</span>`).join("") + (k.label ? `<span class="keylabel">${k.label}</span>` : "") : "";
    }
    if (k) {
      const p = segO(t, k.t - 0.15, k.t + 0.1), q = 1 - seg(t, Math.min(k.end, k.t + 1.8) - 0.25, Math.min(k.end, k.t + 1.8));
      css(keys, { opacity: Math.min(p, q), transform: `translateY(${(1 - p) * 16}px) scale(${0.96 + 0.04 * p})` });
    }
    return cur;
  }

  // ---------- hook ----------
  function hook(t) {
    const u = t - T.hook.start;
    const m = segO(u, 0.1, 0.9);
    css($("hk-mark"), { opacity: m, transform: `translateY(${(1 - m) * 24}px) scale(${0.9 + 0.1 * m})` });
    show($("hk-wm"), segO(u, 0.35, 1.2), 26);
    show($("hk-sub"), seg(t, wf("hook", "every") - 0.2, wf("hook", "every") + 0.4), 14);
    $("hk-hl").style.setProperty("--hl-w", `${100 * seg(t, wf("hook", "key"), wf("hook", "key") + 0.7)}%`);
    show($("hk-badge"), seg(t, wf("hook", "clone") - 0.3, wf("hook", "clone") + 0.3), 12);
  }
  ev(T.hook.start + 0.2, "chime", { v: 0.7 });

  // ---------- proof ----------
  const LINES = [
    ["$ npm test", "dim"], ["✓ 35 unit tests passed", "ok"], ["  reducer · history · storage · keys", "dim"],
    ["$ npm run e2e", "dim"], ["✓ 17 browser tests passed", "ok"], ["  desktop + mobile, live site", "dim"], ["✓ 0 console errors", "ok"],
  ];
  $("tests").innerHTML = LINES.map(([s, c], i) => `<div id="tl${i}" class="${c}">${s}</div>`).join("");
  const PR = () => ({ a: T.proof.start + 0.6, b: W.proof.some((x) => /^52/.test(x[0])) ? wf("proof", "52") : wf("proof", "fifty") });
  const NODES = ["n0", "n1", "n2", "n3", "n4"], WIRES = ["w0", "w1", "w2", "w3"];
  function proof(t) {
    const u = t - T.proof.start, { a, b } = PR();
    show(document.querySelector("#s-proof .head"), segO(u, 0.05, 0.6), 16);
    const nodeAt = [T.proof.voice, wf("proof", "pure"), T.proof.voice + 0.2, wf("proof", "versioned"), wf("proof", "cross")];
    NODES.forEach((n, i) => show($(n), seg(t, nodeAt[i] - 0.2, nodeAt[i] + 0.35), 18));
    const wireAt = [nodeAt[1], nodeAt[2] + 0.3, nodeAt[3], nodeAt[4]];
    WIRES.forEach((x, i) => { $(x).style.opacity = seg(t, wireAt[i] - 0.1, wireAt[i] + 0.3); });
    show($("tests"), seg(t, a, a + 0.5), 20);
    LINES.forEach((_, i) => { const x = a + 0.4 + (b - a + 0.6) * (i / LINES.length); $("tl" + i).style.opacity = seg(t, x, x + 0.2); });
  }

  // ---------- close ----------
  function close(t) {
    const u = t - T.close.start;
    const m = segO(u, 0.1, 0.9);
    css($("cl-mark"), { opacity: m, transform: `translateY(${(1 - m) * 24}px)` });
    show($("cl-wm"), segO(u, 0.25, 1.0), 26);
    show($("cl-url"), seg(t, wf("close", "live") - 0.3, wf("close", "live") + 0.3), 14);
    $("cl-hl").style.setProperty("--hl-w", `${100 * seg(t, wf("close", "live"), wf("close", "live") + 0.9)}%`);
    show($("cl-repo"), seg(t, wf("close", "open") - 0.2, wf("close", "open") + 0.4), 12);
    show($("cl-badge"), seg(t, wf("close", "live") + 0.9, wf("close", "live") + 1.5), 10);
  }

  // after all helpers exist: register the remaining cues
  ev(PR().a + 0.4, "check", { k: 0 }); ev(PR().b, "check", { k: 1 }); ev(PR().b + 0.6, "check", { k: 2 });
  ev(T.close.start + 0.15, "chime"); ev(wf("close", "live"), "final");

  const RUN = { "s-hook": hook, "s-proof": proof, "s-close": close };
  for (const id in S) RUN["s-" + id] = (t) => product(id, t);
  window.seek = function (t) {
    for (const id in WIN) {
      const [a, b] = WIN[id], el = $(id);
      const on = t > a - 0.01 && t < b + 0.01;
      el.style.visibility = on ? "visible" : "hidden";
      if (!on) { el.style.opacity = 0; continue; }
      el.style.opacity = id === "s-hook" ? 1 : seg(t, a, a + FADE);
      RUN[id](t);
    }
  };
  EVENTS.sort((a, b) => a.t - b.t);
  window.READY = Promise.all([document.fonts.ready, ...[...document.images].map((i) => (i.complete ? 1 : new Promise((r) => (i.onload = i.onerror = r))))]).then(() => window.seek(0));
})();
