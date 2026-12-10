#!/bin/sh
# Read-only: is this checkout ready to drive? Prints problems, exits non-zero if any.
cd "$(dirname "$0")/../../.."
bad=0
[ -d node_modules ] || { echo "MISSING node_modules: run npm ci"; bad=1; }
command -v go >/dev/null || { echo "MISSING go"; bad=1; }
ls "$HOME/Library/Caches/ms-playwright" "$HOME/.cache/ms-playwright" 2>/dev/null | grep -q chromium || { echo "MISSING chromium: npx playwright install chromium"; bad=1; }
[ -f public/data/cards.json ] || { echo "MISSING public/data/cards.json"; bad=1; }
hash=$(node -e 'console.log([...process.cwd()].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,7)%900)')
for port in $((18100+hash)) $((19100+hash)); do
  if lsof -nP -iTCP:$port -sTCP:LISTEN >/dev/null 2>&1; then echo "PORT $port in use (stale run? Playwright refuses to reuse it)"; bad=1; fi
done
[ $bad -eq 0 ] && echo "ok: api :$((18100+hash)) and web :$((19100+hash)) free"
exit $bad
