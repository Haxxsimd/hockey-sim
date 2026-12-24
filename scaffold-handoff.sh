#!/usr/bin/env bash
# scaffold-handoff.sh — run from the folder containing your repos
set -euo pipefail

for repo in hockey-sim skrotlabbet my-wiki pd2-helper \
            beginner-tech-guides tech-inventory-tracker \
            learningthings my-first-project; do
  [ -d "$repo" ] || { echo "skip $repo (not found)"; continue; }

  if [ ! -f "$repo/HANDOFF.md" ]; then
    cat > "$repo/HANDOFF.md" <<EOF
# Handoff — $repo

Updated: $(date +%F) | Session: 0

## Objective
<TODO: one or two sentences>

## Current state
<TODO>

## Next step
<TODO: one concrete action>

## Decisions made this session
- none yet

## Tried and ruled out
- none yet

## Do not touch
- <TODO>

## Verified / not verified
- Not verified: nothing checked this session

## Open questions for the owner
- <TODO>

## Environment
- Run tests: <TODO>
- Run app: <TODO>
EOF
    echo "created $repo/HANDOFF.md"
  fi

  if [ ! -f "$repo/DECISIONS.md" ]; then
    cat > "$repo/DECISIONS.md" <<EOF
# Decisions — $repo

Append-only. Never edit an old entry; supersede it with a new one.
Format: date, decision, why, status, revisit-when.
EOF
    echo "created $repo/DECISIONS.md"
  fi