# Matchmotor: Hockey-Sim v2

## 1. Rinkens koordinatsystem (IIHF-standard)
Motorn arbetar i riktiga meter på en standardiserad europeisk rink (`60 m × 30 m`) så att fysik, avstånd och skottvinklar blir enkla att räkna på och skala i Canvas:

- **X-axel (`0` till `60`):**
  - `x = 0`: Hemmalagets kortsarg (vänster)
  - `x = 4`: Hemmalagets mållinje
  - `x = 21`: Vänster blålinje
  - `x = 30`: Mittlinje (rödlinje)
  - `x = 39`: Höger blålinje
  - `x = 56`: Bortalagets mållinje
  - `x = 60`: Bortalagets kortsarg (höger)
- **Y-axel (`0` till `30`):**
  - `y = 0`: Övre långsarg
  - `y = 15`: Rink-mitten (målens mittpunkt)
  - `y = 30`: Nedre långsarg

*(Rinkens hörn rundas av med radie `8.5 m` vid väggkollisioner för puck och spelare.)*

---

## 2. Tidssteg & simuleringstakt
- **Simuleringsfrekvens:** `4` till `10` ticks per effektiv matchsekund (rekommendation för Fas 2: **5 ticks/sek**, dvs. `dt = 0.2 s`).
- En 20-minutersperiod = `6 000` ticks. En hel match (60 min) = `18 000` ticks — lätt och blixtsnabbt att simulera i TypeScript och lätt att interpolera mjukt till 60 FPS i HTML5 Canvas.
- **Avblåsningar:** Vid mål, utvisning, blockering eller icing pausas klockan och nästa tick startar med `FACEOFF` på rätt tekningscirkel.

---

## 3. Spelarbeteende & taktiska formationer
Varje utespelare styrs av ett målstyrt beteende baserat på:
1. **Spelfas:** `OFFENSE` (eget lag har puck), `DEFENSE` (motståndaren har puck), `LOOSE_PUCK` (puckkamp), `TRANSITION` (omställning).
2. **Ankarposition (Anchor):** Varje roll (`C`, `LW`, `RW`, `LD`, `RD`) har en taktisk ankarposition som flyttar sig dynamiskt med puckens zon.
3. **Beslut per tick:** Spelaren med pucken utvärderar `SHOOT`, `PASS`, `SKATE` eller `DUMP` utifrån avstånd till mål, täckning av motståndare, egna attribut (`hockeySense`, `shooting`, `passing`) och lagets taktik.

### Powerplay & Boxplay
Styrkeförhållandet (`5v5`, `5v4`, `5v3`, `4v4`, `3v3`) byter direkt till särskilda ankarpositioner:
- **Powerplay (ex. `1-3-1`):** 1 back på blålinjen i mitten, 2 spelare på varsin flank (halvsarg/tekningscirkel), 1 "bumper" i skottsektorn (slot), 1 skymmare framför mål.
- **Boxplay (ex. `Passive Box` / `Aggressive Diamond`):** 4 spelare håller tätt kring slottet och skiftar gemensamt mot pucksidan för att skära av diagonalpassningar. Forwards (`C`, `LW`) står högt och backarna (`LD`, `RD`) närmast mål.

### Vem är på isen (`src/engine/match/teamUnit.ts`)
När laget har en `Team.lineup` gäller:

| Situation | Spelare |
| :--- | :--- |
| `5v5`, `4v4`, `3v3` | Aktuell kedja och backpar, i tur och ordning |
| `5v4`, `5v3` | `pp1` och `pp2` växelvis. Varje ny utvisning börjar med första enheten. |
| `4v3` | PP-enheten utan `RD` (spelaren framför mål) |
| `4v5` | `pk1` och `pk2` växelvis, med samma omstart |
| `3v5`, `3v4` | BP-enheten utan `LW` |

- `starterId` står i mål hela matchen.
- En tom plats dubbelbyts av spelaren på samma position i den första kedja eller det första par som har någon där. Helt tomma kedjor och par hoppas över.
- En utvisad spelare ersätts av nästa lediga spelare av samma slag (forward eller back).
- Utan `lineup` delas laget in efter betyg, och PP och BP tas ur aktuell kedja och backpar.

---

## 4. Kedjebyten & uthållighet (Stamina)
- Spelare på isen tappar `stamina` varje sekund (snabbare vid högt tempo eller hård forecheck).
- Under `40 %` stamina minskar skridskohastighet, passningsprecision och skottkvalitet markant.
- Laget byter kedja automatiskt vid avblåsningar eller "on the fly" när pucken är i neutral zon/anfallszon och kedjan varit inne > 40–55 sekunder.

---

## 5. Visningslägen & höjdpunktsfilter
Motorn taggar alla `MatchEvent` med en `importance`-nivå (`1–5`) samt sammanhängande sekvenser (`HighlightClip` med `startTick` och `endTick`, t.ex. 6 sekunder före skott/mål till 2 sekunder efter):
- **Endast viktiga händelser:** Spelar upp klipp med `importance >= 4` (mål, frilägen, stolpskott, utvisningar).
- **Utökade höjdpunkter:** Spelar upp klipp med `importance >= 3` (inkluderar farliga PP-uppställningar och bra räddningar).
- **Hel match:** Spelar alla `TickFrame` i vald hastighet.

---

## 6. Statistiska balansmål (för Vitest-verifiering)
Efter ändringar i matchmotorn ska ett batch-test (t.ex. 200 simulerade matcher med likvärdiga lag) ligga inom realistiska hockeyintervall:

| Mätvärde | Realistiskt målintervall |
| :--- | :--- |
| Mål per lag och match | `2.3 – 3.3` |
| Skott på mål per lag och match | `25 – 34` |
| Räddningsprocent (genomsnittlig målvakt) | `89% – 92%` |
| Powerplay-effektivitet (`5v4`) | `16% – 25%` |
| Skottfrekvens i `5v4` vs. `5v5` | `5v4` måste ge signifikant fler skott/min än `5v5` |
| Bättre lag (snittattribut +3) vinstprocent | `60% – 75%` över 200 matcher |
