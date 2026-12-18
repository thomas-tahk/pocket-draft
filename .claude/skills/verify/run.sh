#!/bin/sh
# Usage: .claude/skills/verify/run.sh [playwright args ...]   (default: the practice-battle journey)
# Runs from the repo root. Playwright starts and stops the Go server and Vite itself, on ports
# derived from this checkout's path (18100+hash api, 19100+hash web), so parallel worktrees don't collide.
# Screenshots: verify-evidence/<journey>/<WxH>/ (gitignored, survives cleanup). Traces: test-results/.
set -e
cd "$(dirname "$0")/../../.."
[ -d node_modules ] || npm ci
[ "$#" -gt 0 ] || set -- e2e/verify-practice.spec.ts
npx playwright test "$@"
