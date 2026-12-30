# CLAUDE.md – Claude Code-specifika instruktioner

@.agents/rules/hockey-sim.md

## Claude Code-arbetsflöde
- **Plan Mode** innan nya funktioner byggs (särskilt Fas 3+). Kontrollera
  aktuell fas i `docs/ROADMAP.md`.
- Kör `/clear` mellan avslutade deluppgifter så gammal kontext inte smutsar
  ner minnet.
- Läs `HANDOFF.md` i början av varje session för aktuellt läge och nästa steg.
- Avsluta varje uppgift med `npm run verify`.
- Vid arbete med `src/engine/`: kör `npm run verify` *innan* du rapporterar klart.
