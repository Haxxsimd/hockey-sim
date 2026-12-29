# AGENTS.md – Instruktioner för AI-agenter (hockey-sim v2)

Denna fil pekar på projektets gemensamma regler och dokumentation så att både Antigravity och Claude Code arbetar efter exakt samma facit.

## Obligatorisk läsning före kodning
1. [.agents/rules/hockey-sim.md](.agents/rules/hockey-sim.md)
2. [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)
3. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
4. [docs/MATCH_ENGINE.md](docs/MATCH_ENGINE.md)
5. [docs/ROADMAP.md](docs/ROADMAP.md)

## Kort sammanfattning
- `src/engine/` får **aldrig** känna till React, DOM eller Canvas.
- `src/ui/` (`rink/`, `screens/`) får **aldrig** innehålla hockey- eller simuleringslogik.
- `data/leagues/` äger alla ligadefinitioner.
- `tests/` äger all Vitest-verifiering av motorn.
- Följ fasordningen i [docs/ROADMAP.md](docs/ROADMAP.md) och verifiera med `npm run typecheck` + `npm test`.
