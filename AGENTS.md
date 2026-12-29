# AGENTS.md – Instruktioner för AI-agenter (hockey-sim v2)

Denna fil gäller för Antigravity och andra agenter som följer AGENTS.md-konventionen.
Claude Code läser `CLAUDE.md`, men båda pekar på samma regelkälla.

## Obligatorisk läsning före kodning
1. [.agents/rules/hockey-sim.md](.agents/rules/hockey-sim.md)  ← regler
2. [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)
3. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
4. [docs/MATCH_ENGINE.md](docs/MATCH_ENGINE.md)
5. [docs/ROADMAP.md](docs/ROADMAP.md)
6. [HANDOFF.md](HANDOFF.md)  ← aktuell session

## Kort sammanfattning
- `src/engine/` får aldrig känna till React, DOM eller Canvas.
- `src/ui/` får aldrig innehålla hockey- eller simuleringslogik.
- `data/leagues/` äger alla ligadefinitioner.
- `tests/` äger all Vitest-verifiering av motorn.
- Följ fasordningen i `docs/ROADMAP.md`.
- Avsluta varje uppgift med `npm run verify`.
