# Projektregler: Hockey-Sim v2

## Teknikstack
- Språk: TypeScript (strict mode).
- Kärnmotor (`src/engine/`): Ren TypeScript + Node.js, testas med Vitest.
- Gränssnitt (`src/ui/`): React + Vite + HTML5 Canvas (2D-rink uppifrån).
- Data (`data/`): JSON-filer för ligor, lag och regelverk.

## Hårda arkitekturregler
1. **Total separation:** Kod i `src/engine/` får ALDRIG importera React, DOM-API:er, `window`, `document` eller Canvas. Motorn ska alltid kunna köras och testas helt headless.
2. **Deterministisk simulering:** `Math.random()` är förbjudet i `src/engine/`. All slump måste gå via en seedad RNG (`rng.ts`) så att matcher och tester alltid kan återskapas exakt.
3. **Datadrivna ligor:** Hårdkoda aldrig en specifik liga eller ett specifikt lands regler i motorn. Alla ligor definieras som data (nivå, rykte, antal lag, upp-/nedflyttning, ekonomiska ramar).
4. **Delegeringsprincip (Casual vs. Avancerat):** Alla managementsystem (träning, scouting, laguttagning, kontrakt) ska stödja `managedBy: "player" | "assistant"` från grunden.
5. **Scouting med dimma:** Spelare har alltid dolda sanna attribut i motorn och separata scoutade intervall som exponeras till UI.

## Arbetsflöde
- Läs alltid relevant dokument i `docs/` innan du planerar eller skriver ny kod.
- Arbeta strikt med en fas och ett delmål i taget enligt `docs/ROADMAP.md`.
- Rör aldrig UI-kod när uppgiften gäller `src/engine/`, och ändra aldrig simuleringslogik för att lösa ett visuellt problem i `src/ui/`.
- Skriv och kör alltid Vitest-tester (`npm test`) efter varje ändring i `src/engine/`. Ändringar i matchmotorn ska verifieras statistiskt (t.ex. att 5-mot-4 ger fler skott än 5-mot-5).
