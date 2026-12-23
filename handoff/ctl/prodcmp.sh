#!/usr/bin/env bash
# Builds origin/main and the given checkout as production builds and compares them.
# Usage: prodcmp.sh <checkout dir> <label>
set -euo pipefail
CTL=/tmp/claude-0/s/141306131677/scratchpad/ctl
HEAD_DIR="$1"
LABEL="$2"
BASE="$CTL/base-main"
if [ ! -d "$BASE" ]; then
  git -C /home/user/site-template worktree add --detach "$BASE" origin/main >/dev/null 2>&1
  npm ci --prefix "$BASE" >/dev/null 2>&1
fi
BASE_SHA=$(git -C "$BASE" rev-parse --short HEAD)
MAIN_SHA=$(git -C /home/user/site-template rev-parse --short origin/main)
if [ "$BASE_SHA" != "$MAIN_SHA" ] || [ ! -d "$CTL/base-out-$MAIN_SHA" ]; then
  git -C "$BASE" checkout --detach origin/main >/dev/null 2>&1
  npm ci --prefix "$BASE" >/dev/null 2>&1
  WORKERS_CI=1 WORKERS_CI_BRANCH=main npm run build --prefix "$BASE" >"$CTL/base-build.log" 2>&1
  rm -rf "$CTL/base-out-$MAIN_SHA"
  cp -r "$BASE/out" "$CTL/base-out-$MAIN_SHA"
fi
WORKERS_CI=1 WORKERS_CI_BRANCH=main npm run build --prefix "$HEAD_DIR" >"$CTL/head-build-$LABEL.log" 2>&1
rm -rf "$CTL/head-out-$LABEL"
cp -r "$HEAD_DIR/out" "$CTL/head-out-$LABEL"
node "$CTL/prodcmp.mjs" "$CTL/base-out-$MAIN_SHA" "$CTL/head-out-$LABEL" >"$CTL/prodcmp-$LABEL.json"
cat "$CTL/prodcmp-$LABEL.json"
