#!/usr/bin/env bash
# Automated version of .agents/workflows/verify-engine.md. Run via `npm run verify`.
set -euo pipefail
cd "$(dirname "$0")/.."

# Fails if the pattern is found in src/engine/, or if grep itself fails.
forbid() {
  local label="$1" pattern="$2" status=0
  grep -rnE "$pattern" src/engine/ || status=$?
  case "$status" in
    0) echo "FAIL: $label found in src/engine/" >&2; exit 1 ;;
    1) echo "OK: no $label in src/engine/" ;;
    *) echo "FAIL: could not search src/engine/" >&2; exit "$status" ;;
  esac
}

forbid "UI/DOM dependencies" "from ['\"]react|src/ui|/ui/|\b(window|document)\b|HTMLCanvasElement"
forbid "Math.random" "Math\.random"

npm run typecheck
npm test
