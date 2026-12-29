#!/usr/bin/env bash
set -euo pipefail

echo "== 1. Engine/UI-separation =="
if grep -rnE "from ['\"](react|.*src/ui)|window\.|document\.|HTMLCanvasElement" src/engine/; then
  echo "❌ Förbjudna beroenden i src/engine/"
  exit 1
fi

echo "== 2. Ingen Math.random i motorn =="
if grep -rn "Math.random" src/engine/; then
  echo "❌ Math.random hittad i src/engine/"
  exit 1
fi

echo "== 3. TypeScript (engine isolerat) =="
npx tsc -p tsconfig.engine.json --noEmit

echo "== 4. TypeScript (hela projektet) =="
npm run typecheck

echo "== 5. Vitest =="
npx vitest run

echo "✅ Alla kontroller passerade"
