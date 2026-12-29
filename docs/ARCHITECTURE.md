# Architecture Document – European Hockey Manager (v2)

## 1. Huvudprincip: Strikt tvålagring (Headless Engine + Dum UI)

All kod delas upp i två strikt separerade lager så att affärsregler, hockeysimulering och ekonomi kan testas blixtsnabbt i Node/Vitest utan webbläsare:

```text
src/
├── engine/          # 100 % ren TypeScript (inga React-, DOM- eller Canvas-importer)
│   ├── core/        # PRNG, ID-typer, klocka/datum, kommando-/eventtyper
│   ├── model/       # Spelare, lag, kontrakt, ligor, taktik, karriärstate
│   ├── match/       # Tick-baserad matchmotor, 2D-positionering, AI/taktik, events
│   ├── scouting/    # Dolda värden vs. scoutade intervall, scout-uppdrag
│   ├── training/    # Veckoträning, återhämtning, åldrande & PA-utveckling
│   ├── world/       # Ligapyramid, schema, tabeller, upp-/nedflyttning, jobbmarknad
│   └── save/        # Serialisering, migrering (schemaVersion) och validering
├── data/            # Datadrivna JSON/TS-definitioner (ligor, pyramider, namn, mallar)
├── rink/            # HTML5 Canvas-renderare för 2D-rink och uppspelning av MatchFrame
└── ui/              # React-komponenter, vyer, tabeller, matchkontroll & app-state
```

### Beroenderegler (får aldrig brytas)
1. `src/engine/**` får **endast** importera från `src/engine/**` och rena datatyper/datafiler i `src/data/**`.
2. `src/rink/**` får importera lästyper från `src/engine/` (t.ex. `MatchFrame`, `MatchEvent`), men **aldrig** mutera motorns state eller beräkna matchutfall.
3. `src/ui/**` pratar med motorn via ett tydligt gränssnitt (`GameController` / rena funktioner `dispatch(state, command)`) och läser färdiga *ViewModels*/snapshots.

---

## 2. Dataflöde

### Dag-till-dag / Karriärloop
1. UI skickar ett typat kommando till motorn (t.ex. `SetLineup`, `AssignScout`, `SetTrainingFocus`, `AdvanceDay`, `PlayMatch`).
2. Motorn kör deterministisk logik med sparad PRNG-state, uppdaterar `WorldState` och returnerar nya händelser/inkorgsmeddelanden.
3. För system med `managedBy: "assistant"` kör motorn automatiskt assistentens beslutsfunktion innan dagen eller matchen simuleras.
4. UI renderar om utifrån den uppdaterade snapshoten (inklusive filtrerade scouting-intervall – aldrig råa `hidden`-värden direkt till spelaren!).

### Matchflöde (Live & Snabbsimulering)
- **Live-match:** Matchmotorn kan antingen förberäkna hela matchen som en deterministisk sekvens av `MatchFrame` + `MatchEvent` *per segment* (mellan avblåsningar/pauser) eller stega period/minut/byte i realtid, så att spelaren kan pausa när som helst, ändra taktik och låta motorn fortsätta från exakt det tillståndet.
- **Snabbsimulering (bakgrundsmatcher i alla ligor):** Andra matcher i ligapyramiden använder samma grundmotor (eller en snabbare statistisk väg med identisk taktisk/attribut-balans) utan att behöva lagra alla 2D-koordinater i minnet.

---

## 3. Datadriven värld & sparfiler

### Ligadata (`src/data/leagues/`)
- Varje liga definieras deklarativt (t.ex. `swe_div1.json`, `swe_allsvenskan.json`, `swe_shl.json`, samt europeiska ligor i senare steg).
- Motorn validerar att alla `promotionTargetId`/`relegationTargetId` och lagantal hänger ihop vid världsstart.

### Sparfiler i webbläsaren
- Hela spelvärlden serialiseras i JSON med explicit `schemaVersion`.
- Primär lagring i webbläsaren: **IndexedDB** (klarar större världar med flera ligor och säsongshistorik utan `localStorage`-gränsen på 5 MB), med enkel **Export/Import av `.json`-fil** för backup.
- Endast nödvändig historik sparas (tabellhistorik, spelarkarriärstatistik, aktuellt truppstate). Gamla 2D-`MatchFrame`-strömmar kastas efter avslutad match om inte användaren explicit sparar en höjdpunkt.

---

## 4. Test- och verifieringsstrategi

Eftersom kärnmotorn är 100 % headless körs alla tunga tester direkt i **Vitest**:
1. **Enhetstester:** Tabellräkning, målskillnad, straff/utvisningstider, scouting-intervall som krymper mot sanna värden, lönebudget.
2. **Determinismtester:** Samma `seed` + samma kommandon ger bit-för-bit identiskt `MatchResult` och `WorldState`.
3. **Statistiska invarianter (Monte Carlo):** Simulera hundratals/tusentals matcher i testsviten för att bevisa att:
   - 5-mot-4 PP ger tydligt fler skott/mål per minut än 5-mot-5.
   - Bättre lag/taktisk anpassning vinner oftare utan att svagare lag blir helt chanslösa.
   - Mål/match, räddningsprocent och utvisningsfrekvens håller sig inom realistiska intervall.
4. **Gränssnittstester:** Enkla röktest/komponenttester eller import-gränskontroll som säkerställer att `src/engine` inte råkat dra in DOM/React.
