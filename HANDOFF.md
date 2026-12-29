# HANDOFF – hockey-sim

## Mål
Bygga en ren, deterministisk hockeysimuleringsmotor i Node.js/TypeScript med tydlig separation mellan simuleringslogik/state och presentation (CLI och enhetstester, inga tunga webb- eller grafikramverk enligt [CLAUDE.MD](CLAUDE.MD)).

## Läge
- Ren simuleringsmotor och säsongssimulering finns på plats (`src/types.ts`, `src/engine.ts`, `src/league.ts`, `src/mock.ts`, `src/report.ts`, `src/rng.ts`).
- Git HEAD: `3760f32` (`docs: add Fable planning prompt with engine measurements`). Ren arbetsträd innan denna överlämning.
- `src/cli` saknas fortfarande; ingen interaktiv CLI finns ännu.

## Nästa steg
1. Invänta godkännande från användaren på plan för minimal CLI (t.ex. `src/cli.ts` med lagval bland de 4 lagen i `src/mock.ts` + utskrift av `roster` och `visible`-attribut via `node:readline/promises`).
2. Lägga till `"cli"`-skript i `package.json` och verifiera körning i terminalen.

## Beslut denna session
- Endast dokumentation (`HANDOFF.md`, `DECISIONS.md`) skapas i denna tur; inga ändringar i simuleringskoden.
- Föreslaget minimalt CLI-spår bygger på Node.js inbyggda `node:readline/promises` utan nya externa beroenden (se `DECISIONS.md`).

## Provat och förkastat
- Inget provat och förkastat i denna session.

## Rör inte
- Befintlig simuleringsmotor i `src/engine.ts`, `src/league.ts`, `src/types.ts`, `src/report.ts` och `src/mock.ts` (fungerar och passerar samtliga tester).

## Verifierat / ej verifierat
- **Verifierat:**
  - `npm test` (`vitest run`): 3 testfiler, 27/27 tester passerar (`src/mock.test.ts`: 12, `src/league.test.ts`: 6, `src/engine.test.ts`: 9).
  - `npm run typecheck` (`tsc --noEmit`): 0 fel (exit code 0).
  - `MatchResult` exporteras i `src/types.ts` (rad 123); `MatchEvent` har fälten `minute`, `side`, `type`, `playerId`, `goalieId?`, `screenerId?`, `isRebound?`, `powerplay?`, `text` (saknar `miss`, `period`, löpande poängställning).
  - `package.json` har endast skripten `test` och `typecheck`; `src/cli` saknas.
- **Ej verifierat:**
  - Eventuell miljö på `sec-lab` (`/home/simon/src/hockey-sim`), samt innehåll i `AGENTS.md` eller tidigare `HANDOFF.md`/`DECISIONS.md` (fanns ej i denna katalog).
  - Körning av `src/cli.ts` med `node --experimental-strip-types` (ej implementerat eller testat).
  - Detaljinnehåll i `docs/fable-prompt.md` och `src/*.test.ts` (ej lästa rad för rad).

## Öppna frågor
- Vilken prompt/uppgift som ska köras härnäst (om minimal CLI med lagval + roster-utskrift ska implementeras nu).
- Om `sec-lab`-repot har avvikande filer (`AGENTS.md`, tidigare `HANDOFF.md`/`DECISIONS.md`) som behöver synkas.

## Miljö
- Arbetskatalog: `C:\Users\Administratör\Projects\hockey-sim` (Windows)
- Node.js: `v26.13.0`, npm: `11.20.0`
- DevDependencies: `typescript ^7.0.2`, `vitest ^5.1.0`, `@types/node ^26.6.6`
