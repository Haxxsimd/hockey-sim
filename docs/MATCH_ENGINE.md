# Match Engine Specification – 2D Coordinates & Hockey Logic

## 1. Rinkens koordinatsystem (IIHF-standard)

Motorn räknar i meter på en standardiserad europeisk rink (`60 m × 30 m`), vilket gör både fysik, avstånd och uppritning på HTML5 Canvas enkel och skaloberoende:

- **X-axel:** `0` (vänster kortplank, hemmamål bakom `x = 4`) till `60` (höger kortplank, bortamål framför `x = 56`).
  - Hemmalagets målbur: `x = 4.0`, `y = 15.0` (anfaller åt höger, `+x`).
  - Bortalagets målbur: `x = 56.0`, `y = 15.0` (anfaller åt vänster, `-x`).
  - Blålinjer: `x = 22.5` och `x = 37.5` (anfallszon = `18.5 m` från mållinje till blålinje, mittzon = `15 m`).
  - Mittlinje / mittpunkt: `x = 30.0`, `y = 15.0`.
- **Y-axel:** `0` (övre sarg) till `30` (undre sarg), mittlinje `y = 15.0`.
- **Hörnradien:** `8.5 m` (används av både sargstuds/cirkulation i motorn och uppritning i Canvas).

---

## 2. Tick-modell & spelflöde (Hybrid: Tidssteg + Beslutsträd)

För att få realistisk 2D-rörelse *utan* att bygga en instabil fullskalig fysikmotor används en **5 Hz tick-modell** (`dt = 0.2 s`, dvs. 5 ticks per spelad matchsekund):

- **En 60-minuters match** = `3 × 20 min` effektiv tid (`18 000 ticks` totalt, plus eventuell förlängning/straffar).
- Vid hög simuleringshastighet eller "Endast viktiga händelser" spolar UI:t bara förbi icke-kritiska ticks eller beräknar dem direkt.

### Vad varje `MatchFrame` innehåller
Motorn emitterar rena dataframes till 2D-rinken:

```ts
interface MatchFrame {
  tick: number;
  period: 1 | 2 | 3 | 4; // 4 = OT
  clockSeconds: number;  // 1200 -> 0 per period
  strength: "5v5" | "5v4" | "4v5" | "5v3" | "3v5" | "4v4" | "6v5" | "5v6";
  phase: "FACEOFF" | "BREAKOUT" | "NEUTRAL_TRANSITION" | "OZ_SETUP" | "CHANCE" | "SCRAMBLE" | "STOPPAGE";
  puck: {
    x: number;
    y: number;
    carrierId: string | null;
    targetX?: number;
    targetY?: number;
    isInFlight: boolean;
  };
  players: Array<{
    id: string;
    team: "home" | "away";
    slot: string; // t.ex. "C", "LW", "RW", "LD", "RD", "G"
    jerseyNumber: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    hasPuck: boolean;
  }>;
}
```

### Varför hybridmodell?
I varje tick har spelarna **målankare (anchors)** styrda av spelets fas (`OZ_SETUP`, `BREAKOUT`, `PK_BOX`, osv.) + taktisk formation + lokal rörelse mot puck/markering:
- Spelarna glider mjukt mot sina positioner med hastighet styrd av deras `skating`-attribut och trötthet (byte-längd).
- Puckinnehavaren fattar beslut med jämna intervall (passa till ledig medspelare, dumpa/cirka längs sarg, driva in mot slottet, skjuta) baserat på attribut (`vision`, `passing`, `shooting`), roll (`Sniper`, `Playmaker`, `NetFrontScreen`) och defensivt tryck.

---

## 3. Taktiska formationer på isen (PP, BP & 5v5)

Spelaren ska direkt kunna **se** taktiska val på 2D-rinken:

### Powerplay-uppställningar (5 mot 4 i anfallszon)
- **`1-3-1 Umbrella`:** 1 spelfördelare på blålinjen, 2 skyttar/passare på varsin flank (halvsargen), 1 "bumper" i höga slottet, 1 `NetFrontScreen` precis framför målgården.
- **`Overload`:** Överbelastning på ena sidan (halvsarg + förlängd mållinje + back) för att öppna cross-passning till svag sida.
- **`Spread`:** Brett 3-2 / 2-1-2-mönster som sträcker ut boxplay över hela zonen.

### Boxplay-uppställningar (4 mot 5 i försvarszon)
- **`Box`:** Kompakt fyrkant framför slottet som stänger skottlinjer och prioriterar returer.
- **`Diamond`:** Diamant mot `1-3-1` som sätter press på point-skytten och bumpern men lämnar lite mer yta lågt.
- **`Aggressive Triangle`:** Aktiv press mot puckhållare vid sargen för att tvinga fram misstag och rensningar.

### 5-mot-5-system
- **Forecheck (`2-1-2`, `1-2-2`, `1-3-1 Trap`):** Styr var F1, F2, F3 och backarna placerar sina ankare när motståndaren har pucken i egen zon eller mittzon.
- **Byte & trötthet:** Kedjor byter naturligt var 40–55 sekund vid avblåsning eller flygande byten när pucken är säker, så att en sliten kedja tydligt tappar fart och markering.

---

## 4. Skott, målvakt & orsakslogg (`MatchEvent`)

När ett skott eller en utvisning sker skapas ett `MatchEvent` kopplat till exakt `tick`:
- **Skottkvalitet (xG-liknande beräkning):** Avstånd och vinkel till mål, om passningen korsade centrallinjen (one-timer / royal road), om en `NetFrontScreen`-spelare står i skottlinjen, samt skyttens `shooting` vs. målvaktens position och förmåga.
- **Returer:** Räddade skott har sannolikhet att ge retur i slottet där närliggande spelare jagar pucken.
- **Orsaksfeedback:** Varje mål och högfarlig chans lagrar struktur för en kort förklaring:
  - *Exempel:* `causeTags: ["SCREEN", "POINT_SHOT", "PP"]` → *"Backskott i powerplay går in bakom en skymd målvakt (#12 framför kassen)."*
  - *Exempel:* `causeTags: ["CROSS_ICE_PASS", "TIRED_DEFENSE"]` → *"Crosspass genom slottet efter långt byte ger öppet mål vid bortre stolpen."*

---

## 5. Kalibreringsmål (Europeisk/SHL-nivå)

Alla förändringar i matchmotorn ska testas mot 500–2 000 simulerade matcher i Vitest för att ligga inom realistiska riktvärden:

| Mätvärde | Riktvärde (5v5 + special teams) |
| --- | --- |
| Totala mål per match (båda lagen) | **5,0 – 5,8** |
| Skott på mål per lag och match | **26 – 33** |
| Målvakternas räddningsprocent | **0,895 – 0,915** |
| Powerplay-effektivitet | **18 % – 24 %** |
| Utvisningar per match (båda lagen) | **4 – 7** |
| Hemmafördel (ordinarie + OT) | **52 % – 56 %** |
| Effekt av taktisk skillnad | Tydlig mätbar skillnad (t.ex. PP > 5v5, screen ökar målchans) |
