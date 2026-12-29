# Game Design: Hockey-Sim v2

## 1. Vision & spelkänsla
Hockey-Sim v2 är en djup men lättillgänglig hockeymanager-simulator inspirerad av *Eastside Hockey Manager* och *Football Manager*. Spelaren tar rollen som huvudtränare/sportchef och bygger en karriär genom Europas ligasystem — från mindre divisioner till toppligorna.

Kärnan i spelupplevelsen bygger på fyra pelare:
1. **Trovärdig hockey på isen:** Taktik, kedjekemi, powerplay-uppställningar och trötthet ska märkas tydligt i 2D-vyn.
2. **Skalbart djup (Casual ↔ Avancerat):** Du styr själv hur mycket detaljarbete du vill göra och delegerar resten till din stab.
3. **Osäkerhet genom scouting:** Du ser aldrig exakta spelarbetyg direkt — du bygger kunskap över tid via scouter och matcher.
4. **Långsiktig karriärresa:** Bygg tränarrykte i lägre europeiska divisioner, vinn uppflyttning eller bli värvad av större klubbar.

---

## 2. Casual vs. Avancerat (Delegeringsmodellen)
Istället för två separata spellägen löses balansen genom **delegering per ansvarsområde**. Varje managementsystem har läget `managedBy: "player" | "assistant"`:

| System | `player` (Avancerat) | `assistant` (Casual) |
| :--- | :--- | :--- |
| **Laguttagning & kedjor** | Sätter alla 4 kedjor, backpar, PP/BP-enheter och målvakt | Assisterande väljer bästa friska lag utifrån din grundtaktik |
| **Träning** | Styr lagfokus, intensitet och individuella träningsscheman | Staben kör balanserat standardschema efter säsongens fas |
| **Scouting** | Skickar ut scouter till specifika ligor, roller och spelare | Chefsscouten bevakar automatiskt din liga + närliggande nivåer |
| **Kontrakt & värvningar** | Förhandlar löner, längd och klausuler själv | Sportchefen/assisterande hanterar förlängningar inom budget |
| **Matchcoachning** | Gör kedjebyten, timeouts och taktiska justeringar live | Assisterande sköter matchcoachning och byten automatiskt |

En spelare kan när som helst under en säsong växla enskilda system mellan manuellt och automatiskt läge.

---

## 3. Karriärresa i Europa (Datadriven ligapyramid)
Inga ligor får hårdkodas i spelets logik. Hela Europa byggs upp av länkade JSON-definitioner:
- **Nivåer (Tiers):** Varje liga tillhör en nation och en nivå (t.ex. Tier 1–4), med eget rykte, publiksnitt och lönebudget.
- **Upp- och nedflyttning:** Definieras per liga (direktplats, kvalserie/playout eller stängd liga).
- **Tränarrykte:** Din profil som manager har egna attribut (taktik, spelarutveckling, ledarskap) och ett dynamiskt rykte (0–100) som avgör vilka klubbar som erbjuder dig jobb när tjänster blir lediga.
- **Skalbarhet:** Spelet börjar med 1 testliga i Fas 1, men strukturen stödjer att lägga till hela ligapyramider (t.ex. Sverige, Finland, Schweiz, Tyskland) utan kodändringar i motorn.

---

## 4. Scouting med dimma (Fog of War)
Varje spelare har två uppsättningar attribut:
- **Sanna värden (dolda i motorn):** Exakta heltal `1–20` som används i matchsimuleringen.
- **Scoutade värden (visas i UI):** Ett intervall (t.ex. `Skott: 10–16`) baserat på `scoutingKnowledge` (`0–100 %`).

Regler för kunskap:
- Egna spelare i A-laget har 85–100 % kunskap efter försäsongen.
- Okända spelare i andra ligor startar på 0–20 % kunskap (breda intervall eller `?`).
- Ju högre skicklighet din scout har på bedömning, desto snabbare krymper intervallet och desto lägre är risken för felbedömning.

---

## 5. Träning & spelarutveckling
- **Ålderskurva:** Unga spelare (17–23) utvecklas snabbt av istid och bra träning; spelare i toppålder (24–30) behåller nivå; äldre spelare (31+) tappar gradvis fysiska attribut (skridskoåkning, uthållighet) men kan öka mentala (spelförståelse, positionering).
- **Träningsintensitet:** Hög intensitet ger snabbare utveckling men ökar slitage och skaderisk inför matcher.

---

## 6. Live-match & 2D-rink
Matcherna spelas upp i en klassisk **2D-vy uppifrån** (puck och spelarcirklar med tröjnummer/roll). Fokus ligger på tydlighet: spelaren ska direkt kunna se hur en 1-3-1-uppställning i powerplay fungerar, hur boxplay-boxen flyttar sig och var markeringar brister.

### Visningslägen
1. **Endast viktiga händelser:** Hoppar automatiskt till mål, farliga chanser, utvisningar och avgörande skeden.
2. **Utökade höjdpunkter:** Visar även powerplay-sekvenser, långa anfall och taktiska skiften.
3. **Hel match:** Spelar hela matchen i valbar hastighet (`1x`, `2x`, `4x`, `8x`) med paus och live-justeringar av taktik, kedjor och timeout.
