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
