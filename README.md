# Cadence

**A clean-room, keyboard-first issue tracker.** Built as Round 1 proof for the [haX.baby Clone Hackathon](https://hax.baby/clone): a working answer to "show us how you would rebuild a great piece of software."

Live: https://cadence-clone.pages.dev · 60-second walkthrough: https://youtu.be/pWwgqtn9nmw · Plan: [`docs/plan.html`](docs/plan.html)

> Clone Hackathon study build. Original name, logo, colours, copy and code. Not affiliated with, endorsed by, or copied from any product. No scraped markup, CSS, JS or assets.

## What it does

| Workflow | How |
| --- | --- |
| Create | `C` opens the dialog, `⌘/Ctrl + Enter` saves. Drafts survive closing. "Create more" keeps the dialog open. |
| Navigate | `J` / `K` (or arrows) move focus, `Enter` opens the detail panel, `J` / `K` step through issues while it is open. |
| Change | `S` status, `P` priority, `A` assignee, `L` labels. Type to filter, or press `1`–`9`. Works on one issue or a whole selection. |
| Select | `X` toggles, `Shift+X` / shift-click selects a range; a bulk bar appears. |
| Board | Drag cards between columns and within them; `[` / `]` move the focused issue one status left or right. |
| Find | `/` instant search across key, title and description, with highlights. Filters for status, priority, assignee and label. `⌘/Ctrl + K` command palette with fuzzy ranking over commands and issues. |
| Undo | `⌘/Ctrl + Z`, `⌘/Ctrl + Shift + Z`. Every change, including deletes and drags, is undoable; delete toasts carry an Undo button. |
| Views | `G` then `L` list, `G` then `B` board. Routes are shareable: `#/board/CAD-4`. |

`?` shows every shortcut.

## Architecture

```
keys.ts (chords, g-sequences)  ─┐
pickers, palette, drag & drop  ─┼─> Action ─> reduce(state, action)  (store.ts, pure)
                                │                 │
                                │                 ├─> history: past / present / future (undo, redo, cap 100)
                                │                 ├─> selectIssues(): filter + search + ordering (memoised)
                                │                 └─> persist.ts: versioned envelope in localStorage
                                │                                  └─> storage event → other tabs
                                └─ views: ListView, BoardView, Detail (React 19, memoised rows)
```

- **One state machine.** Every change is a typed `Action` through a pure `reduce()`. No-ops return the same object, so history never records them.
- **Fractional ranks.** Moving a card writes one record (`rank` halfway between neighbours), not a re-index of the column.
- **Versioned persistence.** Envelope `{ v, savedAt, writer, workspace }`. Schema v1 → v2 migration is a pure, tested step.
- **Local-first.** Zero backend, instant writes, works offline. The reducer is transport-agnostic, so a sync server slots in behind `dispatch` later.

## Edge cases handled (and tested)

| Case | Behaviour |
| --- | --- |
| Empty or 200+ character title | Inline error, dialog stays open, nothing saved |
| Corrupt or unreadable saved data | Raw bytes backed up to `cadence:workspace:backup:<ts>`, fresh workspace, a notice explains |
| Data from a newer schema | Refused (never misread), backed up |
| Storage full / disabled | App keeps working in memory; the header says changes are tab-only |
| Two tabs open | Edits sync through `storage` events; undo never jumps across tabs |
| Unknown issue URL | "Issue not found" panel |
| Filters match nothing | Empty state with a one-key way out (`Esc`) |
| Reduced motion | All transitions collapse to 1 ms |
| Mobile (< 768 px) | Sidebar becomes a bottom tab bar, board columns snap, detail goes full screen, no sideways scroll |
| Console hygiene | Every browser test fails on any console error |

## Stack

React 19, TypeScript (strict), Vite. Hand-written CSS with design tokens, light and dark themes. Hand-drawn SVG icons. No UI kit, no CSS framework. Hosted on Cloudflare Pages with security headers (`public/_headers`).

## Run it

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # unit tests (Vitest): reducer, history, persistence, keys, fuzzy
npm run e2e          # browser tests (Playwright + Chrome): desktop and mobile flows
npm run build        # type-check + production build to dist/
```

## AI tool disclosure

Built by Lokesh Basu with Claude Code (Anthropic) as the coding assistant. Lokesh set the product, scope and quality bar; Claude Code wrote the implementation, tests and docs under that direction. Nothing was generated from, or trained on, another product's code: every line is in this repository and explained above.

## Licence

MIT. See [LICENSE](LICENSE).
