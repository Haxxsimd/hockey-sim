# European Hockey Manager (v2)

En djup men lättillgänglig hockeymanager-simulator i webbläsaren, inspirerad av *Eastside Hockey Manager* och *Football Manager*, med fokus på europeisk karriärresa, scouting med dimma, taktik, träning och live-matcher på en 2D-rink.

> **Arkiverad prototyp (v1):** Den ursprungliga textbaserade prototypen finns sparad i branchen [`archive/v1-prototype`](../../tree/archive/v1-prototype).

## Teknikstack

- **Kärnmotor (`src/engine/`)**: Ren, deterministisk TypeScript utan beroenden till webbläsare eller UI.
- **Data (`src/data/`)**: Datadrivna ligor, ligapyramider, namnlistor och taktiska mallar.
- **Gränssnitt (`src/ui/`) & 2D-rink (`src/rink/`)**: React, Vite och HTML5 Canvas.
- **Test & verifiering**: Vitest + `tsc --noEmit`.

## Dokumentationsstyrd utveckling

All utveckling utgår från projektets dokumentation i `docs/`:

1. [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) – Spelkänsla, casual vs. avancerat (stabsdelegering), scouting, träning och europeisk ligapyramid.
2. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) – Lageruppdelning (Headless Engine vs. UI/Canvas), dataflöde, sparfiler och testprinciper.
3. [docs/MATCH_ENGINE.md](docs/MATCH_ENGINE.md) – 2D-rinkens koordinatsystem, tick-modell, PP/BP-formationer, orsaksloggar och kalibreringsmål.
4. [docs/ROADMAP.md](docs/ROADMAP.md) – Vertikala, testbara faser från Fas 0 till Fas 5.
