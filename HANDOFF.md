# HANDOFF – Hockey-Sim v2

**Senast verifierad:** `npm run verify && npm run build` grön vid Fas 3, del 2 (`Team.lineup` i 2D-motorn).

## Mål
Bygga en djup men lättillgänglig europeisk hockeymanager-simulator i webbläsaren (TypeScript + React + Vite + HTML5 Canvas) med strikt separation mellan **headless kärnmotor (`src/engine/`)** och **dumt gränssnitt (`src/ui/`)**.

All utveckling styrs av:
- [.agents/rules/hockey-sim.md](.agents/rules/hockey-sim.md)
- [CLAUDE.md](CLAUDE.md) & [AGENTS.md](AGENTS.md)
- [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/MATCH_ENGINE.md](docs/MATCH_ENGINE.md)
- [docs/ROADMAP.md](docs/ROADMAP.md)

---

## Aktuellt läge (Fas 1 & Fas 2 klara, Fas 3 påbörjad)
- **Git HEAD (före handoff-commit):** `20f791e` (senaste kodcommits: `c56c1c1` Fas 2B, `1df50a2` Fas 2A, `7e5589e` & `8de6e24` Fas 1).
- **Arkiverad v1-prototyp:** Sparad på `archive/v1-prototype` (`9b2fed9`) och `archive/v1-origin-main` (`e14bfae`). Rör inte dessa branches.

### Vad som är byggt & testat
- **Fas 1 (Headless kärna & liga):**
  - `src/engine/rng.ts`: Deterministisk Mulberry32-PRNG + hjälpfunktioner (`randomRange`, `randomInt`, `pickOne`, `shuffle`).
  - `src/engine/types.ts`: Kärndatatyper (`Player`, `Team`, `LeagueDefinition`, `ScoutingReport`, `DelegationSettings`, `MatchResult`, `TickFrame`, `HighlightClip`, `MatchReplayResult`, `GameState`).
  - `src/engine/league/loadLeague.ts` + `data/leagues/test-league.json`: Datadriven ligaladdare och validator (`nordic-div-2`, 8 lag).
  - `src/engine/league/generateRoster.ts`: Deterministisk 22-mannatrupp (`2 G`, `7 D`, `13 F`) med `trueAttributes` (`1–20`), dold `potential` och budgetskalad lön.
  - `src/engine/match/simulateMatch.ts`: Statistisk snabbmatchmotor (3×20 min + 5 min 4v4 OT + straffar utan att räkna straffar i skott/räddningar, `4v4` separerat från `5v5`/`ppSeconds`). Kalibrerad över 200 matcher (`2.53` mål/lag, `29.57` skott/lag, `91.64%` SV%, `19.5%` PP%, `+3` snittattribut = `72.5%` vinster).
  - `src/engine/league/schedule.ts` & `standings.ts`: Berger-schema för godtyckligt antal lag + datadriven tabellsortering (`poäng → målskillnad → gjorda mål → vinster`).

- **Fas 2A (5 Hz 2D-koordinatmotor):**
  - `src/engine/match/rink.ts`: IIHF `60 × 30 m` med `8.5 m` rundade hörn, `clampToRink`, `isInsideRink`, `bounceInRink`.
  - `src/engine/match/formations.ts`: Symmetriska ankarpositioner för `5v5`, målvaktsvinkel samt `5v4` **1-3-1 Powerplay** mot skiftande **4-spelares Boxplay-box**.
  - `src/engine/match/simulateMatch2D.ts`: `5 Hz` tick-motor (`dt = 0.2 s`), garanterar `frames[i].tick === i`, `homeAttacksRight: true` samt kronologiskt sorterade och sammanslagna `HighlightClip[]`.

- **Fas 2B (Vite + React + 2D HTML5 Canvas):**
  - `tsconfig.engine.json`: Isolerad strikt `ES2022`-typkontroll **utan** `DOM`-typer för `src/engine/` och `tests/`.
  - `src/ui/rink/drawRink.ts` & `RinkCanvas.tsx`: HiDPI/Retina 60 FPS-interpolering via `useRef` + `requestAnimationFrame` (interpolerar på `player.id`, snäpper vid hopp `> 6 m`, 0 React re-renders per frame – `onTickChange` max i 5 Hz). Kontrasterande hemma-/bortatröjor och diskret staminabåge.
  - `src/ui/screens/MatchViewer.tsx`: Lagväljare, seed, resultattavla, Play/Paus, `1x`/`2x`/`4x`/`8x`, scrubber, *Nästa höjdpunkt*, *Nästa Powerplay*, alla 3 visningslägen (*Endast viktiga händelser*, *Utökade höjdpunkter*, *Hel match*) och klickbar händelselogg.

- **Fas 3, del 1 (datamodell för laguppställning):**
  - `src/engine/types.ts`: `Lineup`, `LineupSlot`, `ForwardLine`, `DefensePair`, `PowerPlayUnit`, `PenaltyKillUnit`, `LineInstruction`, `PlayerRole`. Nya valfria fält: `Team.lineup`, `Player.role`/`heightCm`/`weightKg` och `trueAttributes.discipline`.
  - `src/engine/management/createLineup.ts`: `createEmptyLineup()` med standardinstruktion per kedja och backpar.
  - `src/engine/management/validateLineup.ts`: returnerar alla fel på en gång (`code`, `path`, `playerId?`).
  - `generateRoster` fyller inte i de nya fälten än.
  - `src/engine/match/teamUnit.ts`: väljer vilka spelare som är på isen. Utvisade spelare ersätts av nästa lediga spelare av samma slag.
  - `formations.ts`: boxplay och uppspel i powerplay placeras efter position, inte ordning (forwards högt och backar lågt i boxen, `LD` sist i uppspelet).

- **Fas 3, del 2 (2D-motorn spelar med laguppställningen):**
  - `buildTeamUnit` i `teamUnit.ts` bygger kedjor, backpar, PP/BP-enheter och målvakt från `Team.lineup`. Reglerna står i `docs/MATCH_ENGINE.md` §3.
  - Utan `lineup` används den automatiska indelningen. Resultaten är oförändrade (200 av 200 matcher identiska).
  - Syns inte i webbläsaren än, eftersom `MatchViewer` skapar lag utan `lineup`. `LineInstruction` påverkar inte matchen än.

---

## Verifieringsstatus (senast körd vid Fas 3, del 2)
- **CI:** `.github/workflows/ci.yml` kör `npm ci`, `npm run verify` och `npm run build` på varje PR och vid push till `main`.
- `npm run verify` (`scripts/verify-engine.sh`):
  - Engine/UI-separation & `Math.random` grep i `src/engine/`: **0 träffar**
  - `npx tsc -p tsconfig.engine.json --noEmit`: **0 fel**
  - `npm run typecheck`: **0 fel**
  - `npm run build` (`vite build`): **OK** (`39` moduler)
  - `npx vitest run`: **9 testfiler, 94/94 tester passerar** (`rng`, `league-loader`, `roster`, `match-engine`, `season`, `match-2d`, `match-2d-lineup`, `lineup`, `team-unit`).

*(Notera att det lokalt i arbetskatalogen även finns ospårade filer utanför själva v2-flödet, t.ex. `github-copilot-cli-commands` och `hockey-sim/`, samt `find_large_files.sh` från `20f791e`.)*

---

## Nästa steg (Fas 3 – Taktik, kedjor & live-matchcoachning)
Enligt [docs/ROADMAP.md](docs/ROADMAP.md) och [CLAUDE.md](CLAUDE.md) ("Planera först, koda sen"):
1. Börja nästa session med att läsa [.agents/rules/hockey-sim.md](.agents/rules/hockey-sim.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/MATCH_ENGINE.md](docs/MATCH_ENGINE.md), [docs/ROADMAP.md](docs/ROADMAP.md) och denna `HANDOFF.md`.
2. Ta fram en plan för nästa del av **Fas 3**:
   - **Föreslaget nästa steg:** kalibrera PP-effektiviteten i 2D-motorn. Den är cirka 31 % utan `lineup` och 32–34 % med, över 200 matcher (mål i `docs/MATCH_ENGINE.md`: 16–25 %). Lägg till ett test som vaktar intervallet.
   - Känd avvikelse: trötthet återhämtas aldrig i 2D-motorn. Snittorken är cirka 16 av 100 redan efter period 1.
   - Automatisk uppställning för `managedBy: "assistant"`, och låt snabbmotorn `simulateMatch.ts` läsa `Team.lineup`.
   - Låt `generateRoster` fylla i roll, längd, vikt och disciplin via en egen slumpström, så att befintliga trupper inte ändras för en given seed.
   - Kedjeredigerare i `src/ui/screens/` (4 anfallskedjor, 3–4 backpar, PP1/PP2, PK1/PK2, målvakter, roller och kedjeinstruktioner).
   - Lagtaktik i motorn (`src/engine/match/`) & UI: forecheck (`2-1-2`, `1-2-2`, `1-3-1 Trap`), anfalls-/försvarszon och PP/BP-formationer (`1-3-1` / `Umbrella`, `Box` / `Diamond`).
   - Utökat stamina-/kedjebytessystem samt live-coachning i `MatchViewer.tsx` (pausa, byt taktik/kedjematchning, timeout, dra målvakt `6v5`).
   - Vitest-invarianter i `tests/` (aggressiv forecheck vs. kontringar/stamina, trötta spelare presterar sämre).
3. Avsluta alltid med `npm run verify && npm run build`.
