# Arkitektur: Hockey-Sim v2

## 1. Huvudprincip: Total separation mellan Engine och UI
Projektet delas i två strikt separerade lager i samma TypeScript-repo:

- **`src/engine/` (Headless Core):** All spel-, match-, liga-, scouting- och träningslogik. Ren TypeScript utan beroenden till React, DOM, `window`, `document` eller Canvas. Ska alltid gå att köra och testa i Node.js via Vitest.
- **`src/ui/` (Presentation & 2D-Canvas):** React + Vite + HTML5 Canvas. Läser endast färdigberäknade tillstånd, händelser och koordinater från `src/engine/` och skickar tillbaka tydliga användarkommandon (actions).

```text
[ data/leagues/*.json ]
          │
          ▼
┌──────────────────────────────┐
│  src/engine/ (Headless TS)   │ ◄── Vitest (automatiska tester)
│  - rng.ts (seedad slump)     │
│  - match/ (2D-simulering)    │
│  - league/ (tabeller, schema)│
│  - management/ (scouting...) │
└──────────────┬───────────────┘
               │  Snapshot / MatchReplay / Commands
               ▼
┌──────────────────────────────┐
│  src/ui/ (React + Canvas)    │
│  - rink/ (HTML5 Canvas 2D)   │
│  - screens/ (Taktik, Tabell) │
└──────────────────────────────┘
```

---

## 2. Determinism & RNG
- `Math.random()` är strikt förbjudet i `src/engine/`.
- All slump går via en deterministisk, seedad PRNG (`src/engine/rng.ts`, t.ex. Mulberry32 eller Xoshiro128).
- Samma `GameState` + samma seed måste alltid producera exakt samma matchresultat, statistik och koordinatström. Detta gör buggar 100 % reproducerbara och möjliggör tillförlitliga enhets- och regressionstester.

---

## 3. Kärndatamodeller (TypeScript)

```ts
export type Position = "G" | "LD" | "RD" | "C" | "LW" | "RW";
export type ManagedBy = "player" | "assistant";

export interface PlayerAttributes {
  // Skridskoåkning & fysik (1–20)
  skating: number;
  stamina: number;
  strength: number;
  // Offensiv (1–20)
  shooting: number;
  passing: number;
  puckControl: number;
  // Defensiv & mentalitet (1–20)
  checking: number;
  positioning: number;
  hockeySense: number;
  // Målvakt (används för G)
  reflexes?: number;
  reboundControl?: number;
}

export interface AttributeRange {
  min: number;
  max: number;
}

export interface Player {
  id: string;
  name: string;
  age: number;
  nationality: string;
  position: Position;
  teamId: string | null;
  trueAttributes: PlayerAttributes; // Dold från UI
  potential: number;                // 1–20, dold från UI
  staminaCurrent: number;           // 0–100 under match/säsong
  morale: number;                   // 0–100
  contract: {
    salaryPerYear: number;
    yearsLeft: number;
  };
}

export interface ScoutingReport {
  playerId: string;
  knowledge: number; // 0–100
  estimatedAttributes: Record<keyof PlayerAttributes, AttributeRange>;
  lastUpdatedDay: number;
}

export interface DelegationSettings {
  lineups: ManagedBy;
  training: ManagedBy;
  scouting: ManagedBy;
  contracts: ManagedBy;
  matchCoaching: ManagedBy;
}
```

---

## 4. Datadriven ligastruktur (`data/leagues/*.json`)

Ligor laddas från JSON och valideras vid start. Exempel på struktur:

```json
{
  "id": "swe-tier-2",
  "name": "Nordic Hockey League Div 2",
  "country": "SE",
  "tier": 2,
  "reputation": 45,
  "regularSeasonRounds": 4,
  "points": { "win": 3, "otWin": 2, "otLoss": 1, "loss": 0 },
  "promotion": { "directSpots": 1, "playoffSpots": 2, "targetLeagueId": "swe-tier-1" },
  "relegation": { "directSpots": 1, "playoffSpots": 1, "targetLeagueId": "swe-tier-3" },
  "budgetRange": { "min": 400000, "max": 1200000 }
}
```

---

## 5. Matchdata till UI (Kontraktet mellan motor och 2D-rink)

Matchmotorn exponerar ett rent gränssnitt så att UI aldrig behöver förstå hockeyregler:

- **Helhetssimulering eller stegvis simulering:** Motorn kan simulera en period/match i ett svep (för snabbsimulering av AI-matcher) eller i små tidsblock (t.ex. 1 sekund eller 1 tick åt gången för live-coachning).
- **`TickFrame`:** Innehåller tid, period, ställning, styrkeförhållande (`5v5`, `5v4`, `5v3`, `4v4`), puckens `(x, y)` och varje aktiv spelares `(id, team, x, y, vx, vy, hasPuck, stamina)`.
- **`MatchEvent`:** Strukturerade händelser (`GOAL`, `SHOT`, `SAVE`, `PENALTY`, `FACEOFF`, `HIT`, `LINE_CHANGE`) kopplade till exakt tick, spelare och koordinat.

---

## 6. Sparfiler & tillståndshantering
- Hela spelets tillstånd samlas i ett enda serialiserbart `GameState`-objekt (ren JSON, inga klassinstanser eller cirkulära referenser).
- I webbläsaren sparas `GameState` i IndexedDB (eller `localStorage` i tidiga faser) samt stödjer export/import som `.json`-fil.
- Varje sparfil har ett `schemaVersion`-fält för framtida migreringar.
