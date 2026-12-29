# Roadmap – Vertikala faser (Fas 1–4)

Utvecklingen sker i vertikala, testbara faser där **varje fas levererar en körbar version i webbläsaren**. Hoppa aldrig till nästa fas innan nuvarande fas uppfyller sina testkrav.

> **Förutsättning (nuvarande steg):** Katalogstrukturen (`.agents/rules/`, `docs/`, `data/leagues/`, `src/engine/`, `src/ui/`, `tests/`) är på plats innan första raden ny v2-kod skrivs. Första steget i Fas 1 initierar `package.json`, `tsconfig.json`, Vite + React och Vitest.

---

## Fas 1 – Datamodell, grundmotor & första testligan
**Mål:** En datadriven testliga i webbläsaren där man väljer lag, ser trupper, simulerar omgångar och följer tabellen (skott/mål/utvisningar fungerar statistiskt).
- Initiera `package.json`, `tsconfig.json`, Vite + React och Vitest (`dev`, `build`, `test`, `typecheck`).
- Kärntyper i `src/engine/types.ts` (`Player`, `Team`, `Lineup`, `LeagueDefinition`, `WorldState`).
- Första JSON-ligan i `data/leagues/` (t.ex. 12 nordiska/europeiska testlag).
- Grundläggande matchmotor i `src/engine/match/` + ligamotor i `src/engine/league/` med seedbar `rng.ts`.
- Första React-vyer i `src/ui/screens/` (lagval, trupp, omgångssimulering, serietabell).
- **Testkrav i `tests/`:** Tabell- och poänglogik, determinismtest samt Monte Carlo-test (500+ matcher) mot riktvärden i `docs/MATCH_ENGINE.md`.

---

## Fas 2 – 2D-rinken & live-uppspelning
**Mål:** Kunna titta på matcherna live på 2D-rinken och se spelarnas rörelser samt PP/BP-formationer i praktiken.
- 5 Hz tick-motor i `src/engine/match/` som genererar `MatchFrame` (`60×30 m` koordinater för puck, 12 utespelare och 2 målvakter) och `MatchEvent` med orsakslogg.
- Tydliga zoner och ankare för 5-mot-5, `1-3-1` powerplay och `Box`/`Diamond` boxplay.
- 2D-canvas + playback-kontroller i `src/ui/rink/` (Paus/Spela, `1x`/`2x`/`4x`/`8x`, visningslägen: *Endast viktiga händelser*, *Utökade höjdpunkter*, *Hel match*).
- **Testkrav i `tests/`:** Verifiera att alla koordinater håller sig inom rinken, att 5v4 PP ger tydligt fler skott/mål per minut än 5v5, och att byten/trötthet fungerar.

---

## Fas 3 – Taktik, kedjor & live-matchcoachning
**Mål:** Dina taktiska inställningar och laguttagningar märks tydligt både på isen och i resultaten.
- Kedje- och rollredigerare i `src/ui/screens/` (4 kedjor, 3 backpar, PP1/PP2, PK1/PK2, målvakt, roller som `Sniper`, `Playmaker`, `NetFrontScreen`).
- Lagtaktik i motor och UI: forecheck (`2-1-2`, `1-2-2`, `1-3-1 Trap`), anfalls-/försvarszon och PP/BP-formationer.
- Live-coachning under match i `src/ui/rink/`: pausa för taktikbyte, timeout eller dra målvakt (`6v5`).
- **Testkrav i `tests/`:** Invarianttester i Vitest som visar mätbar statistisk skillnad mellan taktiska system och roller.

---

## Fas 4 – Scouting, träning, stabsdelegering & europeisk karriär
**Mål:** Hela managerupplevelsen – från casual med assistent till djup karriärresa genom Europas ligapyramid.
- **Scouting med dimma (`src/engine/management/`):** Dolda sanna värden (`CA/PA`, `consistency`) vs. scoutade intervall + `confidence %` i `src/ui/screens/`.
- **Träning & utveckling:** Veckoträning, individuellt fokus, åldrande och tillväxt mot `PA`.
- **Delegering (`managedBy: "player" | "assistant"`):** Assisterande tränare/scout sköter valfria delar för casual-spel eller full kontroll för hardcore-spel.
- **Europeisk ligapyramid (`src/engine/league/` + `data/leagues/`):** Flera sammanlänkade divisioner med upp-/nedflyttning, slutspel, budget/kontrakt, tränarrykte, jobberbjudanden och webbläsarsparning (IndexedDB + JSON-export/import).
- **Testkrav i `tests/`:** Scoutingintervall krymper med observationer, UI-viewmodels läcker aldrig råa `hidden`-attribut, upp-/nedflyttning bevarar rätt antal lag i pyramiden, save/load roundtrip är förlustfri.
