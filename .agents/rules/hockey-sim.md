# Projektregler: Hockey-Sim v2

Detta är den enda källan för projektets regler. Alla agenter (Claude Code,
Antigravity m.fl.) och människor följer denna fil. Agent-specifika
arbetsflöden hör hemma i respektive `CLAUDE.md` / `AGENTS.md`.

## Teknikstack
- Språk: TypeScript (strict mode).
- Kärnmotor (`src/engine/`): Ren TypeScript, testas med Vitest. Får aldrig
  importera React, DOM-API:er, `window`, `document` eller Canvas.
- Gränssnitt (`src/ui/`): React + Vite + HTML5 Canvas (2D-rink uppifrån).
  Dum vy – läser data/frames från motorn och skickar kommandon.
- Data (`data/leagues/`): JSON-filer för ligor, lag och regelverk.
  Hårdkoda aldrig en enskild liga.
- Tester (`tests/`): Vitest-svit för motorn.

## Källsanning (Source of Truth)
- Speldesign & funktioner: `docs/GAME_DESIGN.md`
- Arkitektur & kataloggränser: `docs/ARCHITECTURE.md`
- Matchmotor & 2D-koordinater: `docs/MATCH_ENGINE.md`
- Arbetsordning & faser: `docs/ROADMAP.md`

## Hårda arkitekturregler
1. **Total separation:** Kod i `src/engine/` får ALDRIG importera React, DOM-API:er,
   `window`, `document` eller Canvas. Motorn ska alltid kunna köras headless.
2. **Deterministisk simulering:** `Math.random()` är förbjudet i `src/engine/`.
   All slump måste gå via seedad RNG (`src/engine/rng.ts`).
3. **Datadrivna ligor:** Hårdkoda aldrig en specifik liga eller landspecifika
   regler i motorn. Alla ligor definieras som data.
4. **Delegeringsprincip (Casual vs. Avancerat):** Alla managementsystem
   (träning, scouting, laguttagning, kontrakt) stödjer
   `managedBy: "player" | "assistant"` från grunden.
5. **Scouting med dimma:** Spelare har dolda sanna attribut i motorn och
   separata scoutade intervall som exponeras till UI.

## Katalogstruktur & gränser
- `data/leagues/` – Datadrivna JSON-filer (ligor, pyramider, lag).
- `src/engine/` – Ren TypeScript (`match/`, `management/`, `league/`,
  `rng.ts`, `types.ts`). Ingen UI/DOM/Canvas.
- `src/ui/` – React + HTML5 Canvas (`rink/`, `screens/`). Ingen
  hockey- eller simuleringslogik.
- `tests/` – Vitest-svit för motorn.

## Arbetsflöde
- Läs alltid relevant dokument i `docs/` innan du planerar eller skriver ny kod.
- Arbeta strikt med en fas och ett delmål i taget enligt `docs/ROADMAP.md`.
- Rör aldrig UI-kod när uppgiften gäller `src/engine/`, och ändra aldrig
  simuleringslogik för att lösa ett visuellt problem i `src/ui/`.
- Ändringar i matchmotorn ska verifieras statistiskt (t.ex. att 5v4 ger
  fler skott/min än 5v5) och ligga inom intervallen i `docs/MATCH_ENGINE.md`.
- Avsluta varje uppgift med `npm run verify` (se `scripts/verify-engine.sh`).

## Språk
- Kodsymboler och tekniska kommentarer: engelska.
- UI-texter och dokumentation: svenska.
