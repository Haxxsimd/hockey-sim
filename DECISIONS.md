# DECISIONS – hockey-sim


Append-only. Never edit an old entry; supersede it with a new one.
Format: date, decision, why, status.

---

## 2026-12-24 — Possession exponent stays at 2.0 for now
- Decision: Do not change `POSSESSION_EXPONENT` before benchmarking.
- Why: Current value is the tested baseline; changing it without data
  would make every later balance comparison meaningless.
- Status: active
- Revisit when: after `npm run benchmark` exists and has run 10k matches.

## 2026-12-24 — Text-first interface before browser UI
- Decision: Build the match viewer in the terminal, not React.
- Why: Engine already returns events; terminal is the shortest path to
  a playable match. Browser UI is deferred to 0.3+.
- Status: active
