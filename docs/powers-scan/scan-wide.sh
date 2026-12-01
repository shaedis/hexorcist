#!/usr/bin/env bash
# Clone many public Kiro Power repos (list: wide-repos.txt) and scan them statically with the Hexorcist CLI.
# Nothing from these repos is executed. Clones are shallow, never recurse into submodules and skip Git LFS.
# Clones and raw JSON go to ignored/powers-wide/ (not committed). Run from the repo root. Needs network.
set -uo pipefail
LIST=${1:-docs/powers-scan/wide-repos.txt}
OUT=ignored/powers-wide
mkdir -p "$OUT/src" "$OUT/json"
pnpm build >/dev/null
export GIT_TERMINAL_PROMPT=0 GIT_LFS_SKIP_SMUDGE=1
scan_one() {
  repo=$1; OUT=ignored/powers-wide; key=${repo//\//_}
  [ -s "$OUT/json/$key.json" ] && return 0            # resume: already scanned
  rm -rf "$OUT/src/$key"
  if ! timeout 120 git clone --depth 1 --no-tags --single-branch -q "https://github.com/$repo" "$OUT/src/$key" 2>/dev/null; then
    echo "CLONE-FAIL $repo"; return 0
  fi
  node packages/cli/dist/index.js scan "$OUT/src/$key" --format=json > "$OUT/json/$key.json" 2>/dev/null || true
  [ -s "$OUT/json/$key.json" ] || echo "SCAN-FAIL $repo"
}
export -f scan_one
# macOS has no `timeout`: fall back to perl alarm
command -v timeout >/dev/null || { timeout() { perl -e 'alarm shift; exec @ARGV' "$@"; }; export -f timeout; }
xargs -P 6 -I{} bash -c 'scan_one {}' < "$LIST"
echo "done: $(ls "$OUT/json" | wc -l) scanned"
