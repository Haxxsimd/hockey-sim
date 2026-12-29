# Architecture Document – European Hockey Manager (v2)

## 1. Huvudprincip: Strikt tvålagring (Headless Engine + Dum UI)

All kod delas upp i två strikt separerade lager. **Nyckeln är att `src/engine/` aldrig får veta att React, DOM eller Canvas existerar:**

```text
hockey-sim/
├── .agents/
│   └── rules/
│       └── hockey-sim.md        # Hårda regler som agy alltid läser
├── docs/                        # Projektets specifikationer
├── data/
│   └── leagues/                 # Datadrivna JSON-filer för ligor och lag
├── src/
│   ├── engine/                  # 100 % ren TypeScript (NO React, NO DOM, NO Canvas)
│   │   ├── rng.ts               # Deterministisk seedad slump (återanvänd från v1)
│   │   ├── types.ts             # Gemensamma datamodeller, kommandon, snapshots
│   │   ├── match/               # 2D-simulering, zoner, PP/BP, händelseström
│   │   ├── management/          # Scouting, träning, kontrakt, assisterande tränare
│   │   └── league/              # Ligapyramid, tabeller, upp-/nedflyttning
│   └── ui/                      # React + HTML5 Canvas (läser bara data från engine/)
│       ├── rink/                # 2D-canvas som ritar koordinater + playback-kontroller
│       └── screens/             # Taktik, kedjor, scouting, tabell
└── tests/                       # Vitest-svit för motorn
```

### Beroenderegler (får aldrig brytas)
1. **`src/engine/**`** får endast importera inom `src/engine/**` och rena JSON-data från `data/**`. Inga importer av `react`, `react-dom` eller `src/ui/**`, och inga webbläsarglobaler (`window`, `document`, `localStorage`, `indexedDB`, `CanvasRenderingContext2D`).
2. **`src/ui/rink/**`** får importera lästyper från `src/engine/` (t.ex. `MatchFrame`, `MatchEvent`), men aldrig mutera motorns state eller beräkna hockeyregler.
3. **`src/ui/screens/**`** pratar med motorn via ett tydligt kommando-/snapshot-API och läser alltid filtrerade vyer (t.ex. scoutingintervall istället för råa `hidden`-attribut).

---

## 2. Dataflöde

### Dag-till-dag / Karriärloop (`src/engine/management/` + `src/engine/league/`)
1. UI skickar ett typat kommando till motorn (`SetLineup`, `SetTactics`, `AssignScout`, `SetTrainingFocus`, `AdvanceDay`, `PlayMatch`).
2. Motorn uppdaterar `WorldState` deterministiskt med `rng.ts`.
3. För områden med `managedBy: "assistant"` kör motorn automatiskt assistentens beslutsfunktion innan dagen eller matchen simuleras.
4. UI renderar om utifrån uppdaterad snapshot.

### Matchflöde (`src/engine/match/` → `src/ui/rink/`)
- **Live-match:** `src/engine/match/` simulerar 5 Hz-ticks och ger ifrån sig en ström/lista av `MatchFrame` (puck + 12 spelare + målvakter) och `MatchEvent` (orsakslogg). `src/ui/rink/` spelar bara upp dessa med valfri hastighet och paus/live-coachning.
- **Bakgrundsmatcher:** Övriga matcher i ligapyramiden simuleras med samma attribut- och taktikbalans i motorn utan att spara 2D-frames i minnet.

---

## 3. Datadriven värld & sparfiler

### Ligadata (`data/leagues/`)
- Varje liga definieras deklarativt i JSON (`id`, `name`, `country`, `tier`, `reputation`, `teams`, `schedule`, `playoffFormat`, `promotionTargetId`, `relegationTargetId`, `financeModel`).
- Motorn laddar och validerar länkarna i pyramiden vid start av ny karriär.

### Sparfiler i webbläsaren
- Hela `WorldState` serialiseras som versionshanterad JSON (`schemaVersion`).
- Webbläsaren lagrar sparfiler via ett tunt lager i `src/ui/` (IndexedDB + JSON-export/import), medan serialisering, validering och migrering sker som rena funktioner i `src/engine/`.

---

## 4. Test- och verifieringsstrategi (`tests/`)

Alla motortester ligger i `tests/` och körs headless via **Vitest**:
1. **Enhetstester:** Tabellräkning, upp-/nedflyttning, lönebudget, scouting-dimma som smalnar av, träningsutveckling.
2. **Determinismtester:** Identiskt `seed` + samma kommandon ger exakt samma `MatchResult` och `WorldState`.
3. **Statistiska invarianter (Monte Carlo):** Hundratals/tusentals matcher verifierar mål/match, skott, räddningsprocent, att 5-mot-4 PP skapar tydligt fler chanser än 5-mot-5, och att taktiska val gör mätbar skillnad.
4. **Gränsskydd:** Kontroll att `src/engine/` bygger utan DOM/React-typer och aldrig refererar till `src/ui/`.
