# Roadmap – Vertical Playable Phases

Utvecklingen sker i vertikala faser där **varje fas lämnar efter sig ett testat, fungerande och körbart läge**. Hoppa aldrig till nästa fas innan nuvarande fas uppfyller sina acceptanskriterier.

---

## Fas 0 – Projektgrund & verktyg
**Mål:** Ett rent Vite + React + TypeScript + Vitest-projekt där gränsen mellan `src/engine/` och `src/ui/`/`src/rink/` är tekniskt uppsatt.
- `package.json` med skript för `dev`, `build`, `test` (`vitest run`), `typecheck` (`tsc --noEmit`).
- Tomma/minimala skelettkataloger (`src/engine/`, `src/data/`, `src/rink/`, `src/ui/`) och ett bas-röktest som bevisar att Vitest och Vite fungerar.
- **Acceptanskriterium:** `npm run typecheck`, `npm test` och `npm run build` går igenom utan fel.

---

## Fas 1 – Kärnmodell, statistisk matchmotor & första testligan
**Mål:** En datadriven liga i webbläsaren där man kan se lag, trupper, spela omgångar och följa tabellen.
- Seedbar PRNG + grundläggande datamodell (`Player`, `Team`, `Lineup`, `LeagueDefinition`, `LeagueTable`).
- Första datadefinierade testligan i `src/data/leagues/` (t.ex. 12 fiktiva/nordiska lag, enkel + slutspels/tabellberäkning).
- Grundläggande matchmotor (kan börja med händelsebaserad/tidig tick-motor som matar ut `MatchResult` + `MatchEvent`) med kalibreringstester i Vitest.
- Enkelt React-UI i webbläsaren: Välj klubb, se trupp, klicka "Spela omgång", se tabell & matchresultat.
- **Acceptanskriterium:** Monte Carlo-test över 500 matcher ligger nära kalibreringsmålen i `docs/MATCH_ENGINE.md`, och man kan spela en hel grundserie i webbläsaren.

---

## Fas 2 – 2D-rinken & live-uppspelning
**Mål:** Kunna titta på matcherna live uppifrån i HTML5 Canvas och tydligt se spelarnas rörelser, kedjebyten och PP/BP-formationer.
- 5 Hz tick-motor i `src/engine/match/` som genererar `MatchFrame` (puck + 12 spelare + målvakter i `60×30 m` koordinater).
- Tydliga positioneringsankare för `5v5`, `1-3-1` PP och `Box`/`Diamond` BP.
- Canvas-komponent i `src/rink/` som ritar IIHF-rink, zoner, spelare med tröjnummer, puck och linje/effekt för skott och mål.
- Matchspelare i `src/ui/` med Paus/Spela, hastighet (`1x`, `2x`, `4x`, `8x`), visningslägen (*Endast viktiga händelser*, *Utökade höjdpunkter*, *Hel match*) och orsakslogg bredvid rinken.
- **Acceptanskriterium:** Du kan se en hel match spelas upp live på 2D-rinken, växla visningsläge och direkt se skillnad när ett lag går in i `1-3-1` powerplay mot `Box` boxplay.

---

## Fas 3 – Taktik, roller, kedjor & live-matchcoachning
**Mål:** Dina taktiska val och kedjeändringar påverkar både 2D-rörelsen och matchstatistiken märkbart.
- Kedjeredigerare i UI (4 anfallskedjor, 3 backpar, PP1/PP2, PK1/PK2, målvakt) + roller (`Sniper`, `Playmaker`, `NetFrontScreen`, osv.).
- Lagtaktik: forecheck (`2-1-2`, `1-2-2`, `1-3-1 Trap`), anfallszon, försvarszon, PP- och BP-val.
- Live-coachning under match: pausa och ändra strategi, ta timeout eller plocka målvakten i underläge (`6v5`).
- **Acceptanskriterium:** Vitest-invarianter bevisar mätbar effekt av forecheck/PP-formationer/roller, och förändringar märks visuellt på 2D-rinken.

---

## Fas 4 – Scouting med dimma, träning & stabsdelegering
**Mål:** Rätt balans mellan casual och avancerat genom scouting, spelarutveckling och delegering.
- Inför `hidden` vs. `scouted` attribut (`[min, max]` + `confidence %`) i motorn. UI får aldrig exponera råa `hidden`-attribut.
- Scout-stab och scoutuppdrag (följ liga, lag eller specifik spelare).
- Veckoträning + individuellt träningsfokus + säsongsutveckling (CA mot PA, åldrande).
- `managedBy: "player" | "assistant"` på Laguppställning, Taktik, Träning och Scouting med smart assisterande tränare.
- **Acceptanskriterium:** Med `assistant`-läge på kan en casual-spelare fokusera på matcherna; med `player`-läge ger scouting tydligt smalare intervall över tid och träning flyttar attributen mätbart.

---

## Fas 5 – Europeisk ligapyramid, ekonomi & flersäsongskarriär
**Mål:** En komplett karriärresa från mindre europeiska ligor till storklubbar.
- Flera sammanlänkade ligor i `src/data/leagues/` (t.ex. svensk 3-stegs-pyramid + grannligor i Europa) med upp-/nedflyttning och slutspel.
- Enkel klubbekonomi, spelarbudget/löner, kontrakt och värvningar/free agency.
- Tränarrykte, styrelsekrav och jobberbjudanden från större klubbar mellan eller under säsonger.
- Sparning/laddning i webbläsaren (IndexedDB + JSON-export/import) med `schemaVersion`.
- **Acceptanskriterium:** Spelaren kan starta i en låg division, klara flera säsonger, bli uppflyttad eller byta klubb till en högre liga och spara/ladda karriären utan dataförlust.
