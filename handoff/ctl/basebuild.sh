#!/usr/bin/env bash
# Builds origin/main as a production build and caches it for prodcmp.sh (so two builders never race to make it).
set -euo pipefail
CTL=/tmp/claude-0/s/141306131677/scratchpad/ctl
BASE="$CTL/base-main"
MAIN_SHA=$(git -C /home/user/site-template rev-parse --short origin/main)
if [ -d "$CTL/base-out-$MAIN_SHA" ] && [ "$(git -C "$BASE" rev-parse --short HEAD)" = "$MAIN_SHA" ]; then echo "cached $MAIN_SHA"; exit 0; fi
git -C "$BASE" checkout --detach origin/main >/dev/null 2>&1
npm ci --prefix "$BASE" >/dev/null 2>&1
WORKERS_CI=1 WORKERS_CI_BRANCH=main npm run build --prefix "$BASE" >"$CTL/base-build.log" 2>&1
rm -rf "$CTL/base-out-$MAIN_SHA"
cp -r "$BASE/out" "$CTL/base-out-$MAIN_SHA"
echo "built $MAIN_SHA: $(find "$CTL/base-out-$MAIN_SHA" -type f | wc -l) files"
