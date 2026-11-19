#!/usr/bin/env bash
# Clone each public Power repo, record its commit, and write the Hexorcist JSON scan.
# Clones and JSON go to ignored/powers-scan/ (not committed). Run from the repo root.
set -euo pipefail
REPOS=(
  kirodotdev/powers
  localstack/kiro-powers
  supabase-community/kiro-powers
  praveenc/kiro-powers
  hebertzhu/kiro-powers
  gvatsal60/kiro-powers
  verhasi/kiro-powers
  ellyquence/kiro-document-powers
  whchoi98/kiro-cli-power
)
OUT=ignored/powers-scan
mkdir -p "$OUT/src" "$OUT/json"
pnpm build >/dev/null
for repo in "${REPOS[@]}"; do
  key=${repo//\//_}
  rm -rf "$OUT/src/$key"
  git clone --depth 1 -q "https://github.com/$repo" "$OUT/src/$key"
  node packages/cli/dist/index.js scan "$OUT/src/$key" --format=json > "$OUT/json/$key.json" || true
  echo "$repo $(git -C "$OUT/src/$key" rev-parse --short HEAD) $(jq -r '.verdict + " " + (.findings | length | tostring)' "$OUT/json/$key.json")"
done
python3 docs/powers-scan/build_html.py
