# Project Rules – hockey-sim (v2)

These rules are mandatory for every task in `hockey-sim`.

## 1. Documentation Is the Source of Truth
Always read the relevant specification in `docs/` before planning or modifying code:
- `docs/GAME_DESIGN.md` – Game loop, European pyramid, scouting fog, training, casual/hardcore delegation.
- `docs/ARCHITECTURE.md` – Data models, save files, JSON leagues, and strict engine/UI boundaries.
- `docs/MATCH_ENGINE.md` – Rink coordinates (`60x30 m`), tick model, lines, PP/PK logic, and calibration targets.
- `docs/ROADMAP.md` – Vertical phases (`Fas 1–4`) and test gates.

If a design or architectural rule changes, update `docs/` first or in the same change.

## 2. Hard Architecture Boundary (`src/engine/` vs. `src/ui/`)
- **`src/engine/` MUST NEVER know that React, DOM, or Canvas exist.**
  - Forbidden in `src/engine/`: importing `react`, `react-dom`, `src/ui/`, or referencing `window`, `document`, `localStorage`, `indexedDB`, `CanvasRenderingContext2D`, or `requestAnimationFrame`.
  - Allowed in `src/engine/`: pure TypeScript, `src/engine/**`, and JSON/data schemas from `data/`.
- **`src/ui/` is a dumb renderer & command dispatcher.**
  - `src/ui/rink/` only renders coordinates/frames (`MatchFrame`) and playback controls.
  - `src/ui/screens/` only renders engine snapshots/view models and dispatches typed commands.
  - Forbidden in `src/ui/`: calculating match outcomes, shot probabilities, standings, scouting errors, or player progression.

## 3. Data-Driven World & Determinism
- **Never hardcode a single league.** Leagues, pyramids, rules, budgets, and promotion/relegation live in `data/leagues/*.json`.
- **Never call `Math.random()` in `src/engine/`.** Always use the deterministic seedable PRNG in `src/engine/rng.ts`.
- **Casual vs. Advanced parity:** Management domains (`lineup`, `tactics`, `training`, `scouting`, `contracts`) support `managedBy: "player" | "assistant"`.

## 4. Phase Discipline & Verification
- Follow `docs/ROADMAP.md` strictly in phase order; do not implement later-phase features prematurely.
- Keep all engine tests in `tests/` using Vitest.
- Every change to `src/engine/` must pass `npm run typecheck` and `npm test` before finishing.
- Never modify the archived v1 branches (`archive/v1-prototype`, `archive/v1-origin-main`).
