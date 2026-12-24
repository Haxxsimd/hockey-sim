# hockey-sim


## Objective
Lightweight retro hockey management game: deep simulation, simple
management. Version 0.1 target: one playable season, one league,
four teams.

## Current state
Engine simulates matches and returns an event list. Tests pass.
No interactive layer yet. Match viewer not started.

## Next step
Add src/cli/play.ts: team select (4 teams), then roster print.
No commentary yet. Commit when roster print works.

## Decisions made this session
- Build terminal viewer before browser UI (see DECISIONS.md)
- Keep POSSESSION_EXPONENT at 2.0 until benchmarking exists

## Tried and ruled out
- none yet

## Do not touch
- src/engine.ts balance constants
- existing tests

## Verified / not verified
- Verified: npm test passes (33 tests) on commit abc1234
- Not verified: whether match events contain shooter/save/screen
  fields — check this before building the commentary stepper

## Open questions for the owner
- Direction A/B/C (GM / coach / career): affects 0.2 and 0.3 order

## Environment
- Run tests: npm test
- Typecheck: npm run typecheck
- Dev runs on X79 over SSH; repo at ~/hockey-sim