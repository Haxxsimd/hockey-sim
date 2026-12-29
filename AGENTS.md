# AGENTS.md – Instruktioner för AI-agenter (hockey-sim v2)

Denna fil styr arbetet i `hockey-sim` tillsammans med [CLAUDE.md](CLAUDE.md) och dokumentationen i `docs/`.

## Obligatorisk läsning före kodning
Innan du planerar eller ändrar kod, läs de relevanta specifikationerna:
- [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/MATCH_ENGINE.md](docs/MATCH_ENGINE.md)
- [docs/ROADMAP.md](docs/ROADMAP.md)

## Projektets grundregler
1. **Headless-kärna (`src/engine/`):** Ingen React, ingen Canvas, inga webbläsar-API:er (`window`, `document`, `localStorage`). All logik ska gå att köra och testa i Node/Vitest.
2. **Dumt gränssnitt (`src/ui/`, `src/rink/`):** Renderar snapshots och `MatchFrame`/`MatchEvent`-strömmar från motorn. Ingen hockeymatematik i komponenterna.
3. **Datadrivna ligor (`src/data/`):** Ligapyramid, regler och format definieras i data – aldrig hårdkodade i motorn.
4. **Determinism:** All slump i `src/engine/` går via seedbar PRNG, aldrig `Math.random()`.
5. **Fasdisciplin:** Följ ordningen i [docs/ROADMAP.md](docs/ROADMAP.md). Bygg inte funktioner från senare faser förrän nuvarande fas passerar sina acceptanskriterier.

## Verifieringskrav
- Efter varje kodändring: kör `npm run typecheck` och `npm test`.
- Uppdatera `docs/` om ett arkitektur- eller designbeslut ändras under arbetets gång.
- Rör inte arkivet i branchen `archive/v1-prototype`.
