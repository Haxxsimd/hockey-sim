# CLAUDE.md – Projektregler för hockey-sim (v2)

Läs alltid [.agents/rules/hockey-sim.md](.agents/rules/hockey-sim.md) och relevant fil i `docs/` innan du planerar eller skriver kod.

## Källsanning (Source of Truth)
- Speldesign & funktioner: `docs/GAME_DESIGN.md`
- Arkitektur & kataloggränser: `docs/ARCHITECTURE.md`
- Matchmotor & 2D-koordinater: `docs/MATCH_ENGINE.md`
- Arbetsordning & faser: `docs/ROADMAP.md`

## Katalogstruktur & hårda gränser
- `data/leagues/` – Datadrivna JSON-filer för ligor, pyramider och lag. Hårdkoda aldrig en enskild liga.
- `src/engine/` – 100 % ren TypeScript (`match/`, `management/`, `league/`, `rng.ts`, `types.ts`). **NO React, NO DOM, NO Canvas.**
- `src/ui/` – React + HTML5 Canvas (`rink/`, `screens/`). Dum vy som bara läser data/frames från `src/engine/` och skickar kommandon.
- `tests/` – Vitest-svit för motorn.

## Regler per session
1. **Planera först, koda sen:** Använd Plan Mode innan nya funktioner byggs och kontrollera aktuell fas i `docs/ROADMAP.md`.
2. **Determinism:** Använd alltid `src/engine/rng.ts`, aldrig `Math.random()`.
3. **Verifiera alltid:** Kör `npm run typecheck` och `npm test` efter varje ändring i `src/engine/`.
4. **Rensa kontext mellan deluppgifter:** Kör `/clear` mellan avslutade uppgifter så att gammal kontext inte smutsar ner minnet.
5. **Språk:** Kodsymboler och tekniska kommentarer på engelska; UI-texter och dokumentation på svenska.
