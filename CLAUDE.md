# CLAUDE.md – Projektregler för hockey-sim (v2)

Läs alltid relevant fil i `docs/` innan du planerar eller skriver kod.

## Källsanning (Source of Truth)
- Speldesign & funktioner: `docs/GAME_DESIGN.md`
- Arkitektur & gränser: `docs/ARCHITECTURE.md`
- Matchmotor & 2D-koordinater: `docs/MATCH_ENGINE.md`
- Arbetsordning & faser: `docs/ROADMAP.md`

Om ett beslut ändrar spelregler, datamodell eller faser måste motsvarande fil i `docs/` uppdateras först eller samtidigt.

## Teknikstack
- **Språk:** TypeScript (`strict: true`).
- **UI & 2D-rink:** React + Vite + HTML5 Canvas (körs i webbläsaren).
- **Test:** Vitest (`npm test`) och typkontroll (`npm run typecheck`).

## Hårda arkitekturregler
1. **Total separation Engine vs. UI:**
   - `src/engine/` är 100 % headless. Det är **strängt förbjudet** att importera React, DOM (`window`, `document`, `localStorage`), Canvas eller UI-kod i `src/engine/`.
   - `src/ui/` och `src/rink/` är dumma vyer. De får **aldrig** beräkna matchutfall, skottchanser, tabeller, scoutingbrus eller spelarutveckling – de renderar enbart state/frames från motorn och skickar kommandon till den.
2. **Datadriven ligastruktur:**
   - Hårdkoda aldrig en specifik liga eller tabellstorlek i motorlogiken. Ligor, regler, lönetak och upp-/nedflyttning ska komma från datafiler i `src/data/`.
3. **Determinism:**
   - Använd alltid projektets seedbara PRNG i `src/engine/`. Använd **aldrig** `Math.random()` i simuleringskod.
4. **Delegering som grundmönster:**
   - System för scouting, träning, laguttagning och kontrakt ska byggas med `managedBy: "player" | "assistant"` så casual- och hardcore-spelare använder exakt samma motor.
5. **Språk:**
   - Kodsymboler, typer och kommentarer skrivs på engelska.
   - Speltexter i UI (och referatmallar) skrivs på svenska, samlade så att de enkelt kan lokaliseras.

## Arbetsflöde per session
1. **Planera först, koda sen:** Använd Plan Mode innan nya funktioner byggs. Kontrollera vilken fas och deluppgift i `docs/ROADMAP.md` som gäller.
2. **Bygg vertikalt och smått:** Implementera aldrig framtida faser i förväg. Håll PR/ändringar fokuserade på en avgränsad deluppgift.
3. **Verifiera alltid:** Kör `npm run typecheck` och `npm test` efter varje ändring i `src/engine/`. Vid ändringar i matchmotorn ska statistiska invarianter (mål/match, skott, PP > 5v5) verifieras via tester.
4. **Rensa kontext mellan uppgifter:** Avsluta varje deluppgift med ren status och kör `/clear` innan nästa fristående uppgift påbörjas.
