# Roadmap: Hockey-Sim v2

Projektet byggs i **vertikala, testbara faser**. En ny fas påbörjas aldrig förrän föregående fas passerar alla automatiska tester och går att köra.

---

## Fas 1: Headless kärna, datamodell & testliga (Ingen grafik än)
**Mål:** En stabil, deterministisk och vältestad kärnmotor som kan simulera en hel säsong i 1 JSON-definierad liga.

### Delmål
- [ ] Återställ/skapa `src/engine/rng.ts` (seedad PRNG) och grundtyper i `src/engine/types.ts`.
- [ ] Skapa 1 datadriven testliga i `data/leagues/test-league.json` (t.ex. 8–12 lag) + spelargenerator.
- [ ] Bygg en enkel, statistiskt rimlig matchmotor (`src/engine/match/`) med zoner, skott, mål, utvisningar och grundläggande `5v5` / `5v4`-skillnad.
- [ ] Bygg ligamotor (`src/engine/league/`) med spelschema, tabellsortering (poäng, målskillnad, gjorda mål) och säsongslogik.

### Verifieringskrav (Vitest)
- Determinismtest: Samma seed ger bit-för-bit identiskt match- och säsongsresultat.
- Balanstest över 200 matcher: Mål, skott, räddningsprocent och PP-fördel ligger inom målen i `docs/MATCH_ENGINE.md`.
- Tabelltest: Summan av vinster/förluster och poäng stämmer alltid efter avslutad säsong.

---

## Fas 2: 2D-koordinatmotor & HTML5 Canvas-rink
**Mål:** Se en match spelas live i webbläsaren på en 2D-rink uppifrån med paus, hastighet och tydliga PP/BP-formationer.

### Delmål
- [ ] Utöka `src/engine/match/` så varje tick (`5 ticks/sek`) beräknar `(x, y)`-koordinater för puck och spelare enligt `docs/MATCH_ENGINE.md`.
- [ ] Sätt upp Vite + React i `src/ui/` med en ren 2D-rink i `src/ui/rink/` (HTML5 Canvas med 60 FPS-interpolering).
- [ ] Lägg till uppspelningskontroller: Play/Pause, hastighet (`1x`, `2x`, `4x`, `8x`), matchklocka, ställning och händelselogg.
- [ ] Implementera de tre visningslägena: *Endast viktiga händelser*, *Utökade höjdpunkter* och *Hel match*.

### Verifieringskrav
- `src/engine/` importerar fortfarande noll UI/DOM-moduler (verifieras via lint/import-check).
- Spelare och puck håller sig alltid innanför rinkens koordinater (`0–60`, `0–30`) över 100 simulerade matcher.
- Tydlig visuell skillnad i 2D-vyn mellan `5v5` och `5v4` (`1-3-1` mot `Box`).

---

## Fas 3: Taktik, kedjor & live-matchcoachning
**Mål:** Dina beslut som tränare — både före och under match — ska ge mätbar och synlig effekt på isen.

### Delmål
- [x] Datamodell för laguppställning: `Lineup`, roller, kedjeinstruktioner och `validateLineup` i `src/engine/management/`.
- [x] 2D-motorn använder `Team.lineup` (med automatisk indelning som reserv).
- [ ] Snabbmotorn `simulateMatch` använder `Team.lineup`.
- [ ] Skärm för laguppställning (4 kedjor, 3–4 backpar, PP1/PP2, BP1/BP2, målvakt).
- [ ] Taktikpanel: Forecheck (passiv/balanserad/aggressiv), uppspel, PP-formation (`1-3-1` / `Umbrella`), BP-formation (`Box` / `Diamond`).
- [ ] Kedjebyten och stamina-system i motorn som syns som trötthetsmätare i UI.
- [ ] Live-coachning: Möjlighet att pausa matchen, byta taktik, matcha kedjor eller ta timeout.

### Verifieringskrav (Vitest)
- Taktiktest: Aggressiv forecheck ger fler puckvinster i anfallszon men snabbare stamina-förlust och fler kontringar emot.
- Staminatest: Trötta spelare presterar sämre än utvilade i kontrollerade simuleringar.

---

## Fas 4: Scouting, träning, delegering & Europakarriär
**Mål:** Det kompletta managerspelet med flera ligor, karriärsteg och full Casual/Avancerat-balans.

### Delmål
- [ ] Implementera `DelegationSettings` (`managedBy: "player" | "assistant"`) för alla managementsystem samt AI-logik för assisterande tränare.
- [ ] Bygg scouting-systemet med dolda sanna värden, `ScoutingReport`-intervall och scoutuppdrag.
- [ ] Bygg tränings- och åldersutvecklingssystem mellan matcher och säsonger.
- [ ] Lägg till en flernivå-ligapyramid i `data/leagues/` (t.ex. 2–3 divisioner i minst två europeiska länder) med upp-/nedflyttning, kontrakt, tränarrykte och jobberbjudanden.
- [ ] Lägg till spara/ladda (`GameState` till IndexedDB + JSON-export).

### Verifieringskrav (Vitest)
- Flersäsongstest: 5 raka simulerade säsonger utan krasch, NaN-värden, brutna trupper eller felaktig upp-/nedflyttning.
- Scoutingtest: UI-lagret får aldrig åtkomst till `trueAttributes` direkt utan går via `ScoutingReport`.
