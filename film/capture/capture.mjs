// Real footage for the film: drives the production build with Playwright and saves a PNG per beat.
//   node capture/capture.mjs [baseUrl]   (default http://localhost:4173, `npm run preview` in the repo root)
import { chromium } from "playwright";
import path from "node:path";
const dir = path.join(path.dirname(new URL(import.meta.url).pathname), "shots");
const base = process.argv[2] ?? "http://localhost:4173";
const b = await chromium.launch({ channel: "chrome" });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
const p = await ctx.newPage();
const shot = async (name) => { await p.waitForTimeout(250); await p.mouse.move(1430, 890); await p.screenshot({ path: path.join(dir, name + ".png") }); console.log(name); };
const key = (k) => p.keyboard.press(k);
await p.goto(base + "/#/list");
await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await p.reload();
await p.waitForSelector(".row");
// create
await shot("c0");
await key("c"); await shot("c1");
await p.keyboard.type("Ship the Round 1 proof build", { delay: 20 }); await shot("c2");
await key("ControlOrMeta+Enter"); await shot("c3");
// triage
await p.waitForTimeout(4200);
await key("j"); await key("j"); await shot("t0");
await key("s"); await shot("t1");
await key("3"); await shot("t2");
await key("j"); await key("x"); await key("j"); await key("x"); await shot("t3");
await key("p"); await shot("t4");
await p.keyboard.type("urg"); await key("Enter"); await shot("t5");
await key("Escape");
// palette
await key("ControlOrMeta+k"); await p.keyboard.type("boa", { delay: 60 }); await shot("p0");
await key("Escape");
await key("ControlOrMeta+k"); await p.keyboard.type("new iss", { delay: 40 }); await shot("p1");
await key("Escape");
// board
await p.goto(base + "/#/board"); await p.reload(); await p.waitForSelector(".card");
await key("j"); await key("ArrowRight"); await shot("b0");
await key("]"); await shot("b1");
await key("]"); await shot("b2");
// undo
await p.goto(base + "/#/list"); await p.reload(); await p.waitForSelector(".row");
await key("j"); await shot("u0");
await key("Backspace"); await shot("u1");
await p.getByRole("button", { name: /^Undo/ }).last().click(); await shot("u2");
// detail (for the proof scene)
await key("j"); await key("Enter"); await shot("d0");
await b.close();
