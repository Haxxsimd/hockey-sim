---
description: Verifiera att simuleringsmotorn i src/engine/ följer alla arkitekturregler, typkontroller och Vitest-tester.
---

Kör följande kontroller i ordning och rapportera resultatet tydligt innan uppgiften markeras som klar:

1. **Kontrollera engine/UI-separation:**
   Sök igenom hela `src/engine/` efter förbjudna beroenden: `react`, `src/ui`, `window`, `document` och `HTMLCanvasElement`. Om någon träff hittas, stoppa och åtgärda den direkt.

2. **Kontrollera determinism (ingen `Math.random`):**
   Sök igenom hela `src/engine/` efter `Math.random`. All slump måste gå via den seedade generatorn i `src/engine/rng.ts`.

3. **Kör TypeScript-typkontroll:**
   Kör `npx tsc -p tsconfig.engine.json --noEmit` för att garantera att `src/engine/` kompilerar helt utan DOM-typer, följt av `npm run typecheck` för hela projektet.

4. **Kör testsviten:**
   Kör `npx vitest run` och verifiera att alla tester (inklusive determinism-, tabell- och eventuella balans-/statistiktester) går igenom.

5. **Sammanfatta utfallet:**
   Lista eventuella fel som hittades och åtgärdades, samt visa antal passerade tester. Om något test fallerar, föreslå och genomför inte nya funktioner förrän testsviten är helt grön.
