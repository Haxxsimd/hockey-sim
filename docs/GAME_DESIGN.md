# Game Design Document – European Hockey Manager (v2)

## 1. Vision & spelkänsla
Spelet är en djup men lättillgänglig hockeymanager-simulator i webbläsaren, inspirerad av *Eastside Hockey Manager* och *Football Manager*. Målet är att fånga känslan av att bygga ett lag, sätta en spelidé som **faktiskt syns på isen**, och göra en tränarkarriär från mindre europeiska divisioner upp till kontinentens största ligor.

### Kärnprinciper
- **Djup utan menylabyrint:** Avancerade beslut ska finnas när du vill ha dem, men spelet ska aldrig tvinga dig in i 20 mikromenyer innan varje match.
- **Orsak och verkan:** Taktik, roller, träning och scouting ska märkas tydligt – både i statistiken och direkt på 2D-rinken.
- **Trovärdig europeisk hockey:** Flera ligor i en sammanhängande pyramid, med upp- och nedflyttning, slutspel, budgetar, utlänningskvoter (konfigurerbara per liga) och tränarrykte.

---

## 2. Balansen mellan Casual och Avancerat (Stabsdelegering)

Varje management-område har ett ägarskapsläge:

```ts
type ManagedBy = "player" | "assistant";
```

Spelaren kan när som helst slå av eller på delegering per område:

| Område | `managedBy: "assistant"` (Casual) | `managedBy: "player"` (Avancerat) |
| --- | --- | --- |
| **Laguppställning** | Assistenten tar ut bästa friska spelare utifrån roll och form. | Du sätter kedjor (1–4), backpar (1–3), PP1/PP2, BP1/BP2 och målvakt. |
| **Taktik & roller** | Assistenten väljer balanserad grundtaktik anpassad efter truppen. | Du styr forecheck, styrspel, PP/BP-uppställning och spelarroll per plats. |
| **Träning** | Assistenten sätter säsongsbalanserad lagträning och återhämtning. | Du styr veckofokus, intensitet (skaderisk vs. utveckling) och individuell träning. |
| **Scouting** | Chefsscouten prioriterar automatiskt ligans intressanta spelare. | Du skickar scouter till specifika ligor, klubbar och enskilda spelare. |
| **Kontrakt & värvningar** | Sportchefen/assistenten sköter förlängningar och kompletteringar inom budget. | Du förhandlar löner, kontraktslängd och scoutingdrivna värvningar. |

Även när du spelar *casual* använder assistenten exakt samma underliggande system och lämnar korta beslutssammanfattningar i inkorgen.

---

## 3. Europeisk karriärresa & datadriven ligapyramid

Ligor får aldrig hårdkodas. Hela hockeyvärlden byggs från datadefinitioner (`src/data/leagues/`).

### Ligaprofil (exempel på fält)
- `id`, `name`, `country`, `tier` (1 = högstaliga, 2 = andraliga, 3 = tredjedivision)
- `reputation` (1–100, styr vilka spelare och tränare som lockas dit)
- `teamCount`, `scheduleType` (antal möten, enkel/dubbel/trippelserie)
- `playoffFormat` (`top8`, `top6_playin`, `promotion_series`, etc.)
- `promotionSlots` / `relegationSlots` (kopplade till `nextTierUpId` / `nextTierDownId`)
- `financeModel` (grundbudget, lönetak eller mjukt lönegolv/tak, importregler)

### Karriärloopen
1. **Start:** Du väljer antingen en klubb i en lägre division (t.ex. svensk eller europeisk division 2/3) eller startar som arbetslös tränare med lågt rykte.
2. **Tränarrykte & mål:** Styrelsen sätter säsongsmål utifrån klubbens förväntningar (t.ex. "Klara nytt kontrakt", "Nå kval", "Vinn serien"). Resultat i förhållande till truppstyrka bygger ditt tränarrykte.
3. **Klubbklättring:** När ditt rykte växer får du intervju- och jobberbjudanden från större klubbar i samma liga eller högre ligor i Europa – eller så tar du upp din nuvarande klubb genom seriesystemet.

---

## 4. Scouting med dimma (Fog of War)

Varje spelare har **sanna attribut** dolda i motorn, och **scoutade attribut** som användaren ser.

### Spelarattribut
- **Synliga tekniska/fysiska/mentala attribut (1–20):** t.ex. `skating`, `shooting`, `passing`, `vision`, `checking`, `defense`, `screening`, `faceoffs`, `goalkeeping`.
- **Dolda attribut:**
  - `currentAbility` (CA, 1–200) – samlad spelstyrka just nu.
  - `potentialAbility` (PA, 1–200) – tak för utveckling.
  - `consistency` (1–20) – hur stabil formen är från match till match.
  - `injuryProneness` (1–20) – skadekänslighet.

### Hur dimman fungerar
- Utan scouting visas breda intervall (t.ex. `Skott: 9–17`, `Potential: Okänd / 2–4 stjärnor`) med låg `confidence` (0–100 %).
- Egna spelare i A-truppen har hög men inte alltid 100 % träffsäkerhet (framför allt kring `PA` för unga spelare).
- När scouter observerar en spelare (matcher eller uppdrag) minskar intervallet stegvis: `9–17` → `11–15` → `12–13` → exakt värde vid 95–100 % kunskap.
- Scoutens egen skicklighet (`judgingAbility`, `judgingPotential`) påverkar både hastighet och risk för felbedömning.

---

## 5. Taktik, laguppställning & roller

### Uppställning
- **4 anfallskedjor** (`C`, `LW`, `RW`), **3 backpar** (`LD`, `RD`), **1 startmålvakt + 1 backup**.
- **Special teams:** `PP1`, `PP2` (5 utespelare) och `PK1`, `PK2` (4 utespelare).

### Taktiska roller
- Forwards: `Sniper`, `Playmaker`, `TwoWay`, `PowerForward`, `NetFrontScreen`, `Grinder`.
- Backar: `StayAtHomeD`, `OffensiveD`, `TwoWayD`, `Enforcer`.

### Lagtaktik (som syns på 2D-rinken)
- **Forecheck:** `2-1-2` (aggressiv press), `1-2-2` (balanserad), `1-3-1 Trap` (styrspel i mittzon).
- **Anfallszon:** `Cycle` (cirkulation längs sarg/hörn), `Crash the Net` (skott + trafik framför mål), `Point Shots` (backskott + styrning).
- **Försvarszon:** `Box+1` (kompakt framför mål), `Man-to-Man` (hög press i egen zon).
- **Powerplay:** `1-3-1 Umbrella`, `Overload`, `Spread`.
- **Boxplay:** `Passive Box`, `Diamond`, `Aggressive Triangle`.

---

## 6. Träning & spelarutveckling

- **Veckoschema:** Välj lagfokus (t.ex. *Avslut & PP*, *Defensiv struktur*, *Kondition/Tempo*, *Återhämtning*).
- **Individuellt fokus:** Välj 1–2 attribut eller en ny taktisk roll som en spelare tränar extra på.
- **Utveckling & åldrande:**
  - Unga spelare (ca 17–24 år) utvecklas mot sitt dolda `PA` utifrån speltid, matchprestation, träningskvalitet och truppens tränare.
  - Prime (ca 25–30 år) håller sin nivå med små formsvängningar.
  - Äldre spelare (31+ år) tappar gradvis `skating`/uthållighet medan `vision` och defensivt spelsinne håller längre.

---

## 7. Live-match & 2D-rink

### Visningslägen
Användaren väljer själv hur detaljerat en match spelas upp:
1. **Endast viktiga händelser:** Hoppar mellan mål, utvisningar, PP-lägen och farliga chanser.
2. **Utökade höjdpunkter:** Visar alla farliga sekvenser, byten i special teams och momentumsvängningar.
3. **Hel match:** Kontinuerlig uppspelning av hela matchen med pauser och ställbar hastighet (`1x`, `2x`, `4x`, `8x`).

### Vad du ska kunna se på isen
- Rinken sedd rakt uppifrån (IIHF-proportioner med zoner, tekningscirklar, målgård).
- Alla 12 spelare (cirklar/puckar med tröjnummer och rollindikator) samt puckens rörelse.
- Tydlig skillnad mellan 5-mot-5, `1-3-1`-powerplay, `Box`/`Diamond`-boxplay och spel utan målvakt (6-mot-5).
- **Orsaksfeedback i matchloggen:** Kort, begriplig förklaring vid mål/chanser (t.ex. *"Skymning framför mål av #19 gav fri gata för backskottet"* eller *"Boxplay-boxen drogs isär av passning genom slottet"*).
- **Live-coachning:** Möjlighet att pausa mellan byten/avblåsningar och ändra forecheck, kedjematchning, ta timeout eller plocka målvakten.
