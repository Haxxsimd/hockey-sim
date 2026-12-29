# European Hockey Manager (v2)

En djup men lättillgänglig hockeymanager-simulator i webbläsaren, inspirerad av *Eastside Hockey Manager* och *Football Manager*, med fokus på europeisk karriärresa, scouting med dimma, taktik, träning och live-matcher på en 2D-rink.

> **Arkiverad prototyp (v1):** Den ursprungliga textbaserade prototypen finns sparad i `archive/v1-prototype` (och `archive/v1-origin-main`).

## Katalogstruktur

```text
hockey-sim/
├── .agents/rules/hockey-sim.md  # Hårda regler som agenter alltid läser
├── CLAUDE.md / AGENTS.md        # Projektinstruktioner i roten
├── docs/                        # Projektets facit (design, arkitektur, motor, roadmap)
├── data/leagues/                # Datadrivna JSON-filer för ligor och lag
├── src/
│   ├── engine/                  # 100 % ren TypeScript (NO React, NO DOM, NO Canvas)
│   │   ├── rng.ts               # Deterministisk seedad slump (återanvänd från v1)
│   │   ├── types.ts             # Kärndatatyper
│   │   ├── match/               # 2D-simulering, zoner, PP/BP, händelseström
│   │   ├── management/          # Scouting, träning, kontrakt, assisterande tränare
│   │   └── league/              # Ligapyramid, tabeller, upp-/nedflyttning
│   └── ui/                      # React + HTML5 Canvas (läser bara data från engine/)
│       ├── rink/                # 2D-canvas som ritar koordinater + playback-kontroller
│       └── screens/             # Taktik, kedjor, scouting, tabell
└── tests/                       # Vitest-svit för motorn
```

## Dokumentation

1. [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)
2. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
3. [docs/MATCH_ENGINE.md](docs/MATCH_ENGINE.md)
4. [docs/ROADMAP.md](docs/ROADMAP.md)
