---
name: verify
description: "Prove a pocket-draft screen or flow works the way a player hits it: real Go server + Vite app + Playwright at 390x844 (phone) and 1280x800, with screenshots. Use before calling any UI, battle, draft, shop, deckbuild, run, replay or share change done."
---

# Verify pocket-draft

Surface: a web SPA (Vite/React) over a Go game server. Playwright drives it with touch gestures. Feature list and which spec covers each: `docs/feature-map.md`.

## Launch

Playwright starts and stops both processes itself (`playwright.config.ts` webServer): builds `server/` to `.pd-e2e-server`, serves it on `:18100+hash`, Vite on `:19100+hash` (hash from the checkout path, so worktrees don't collide). Fresh state each run: the server holds one in-memory game; browser storage is empty. Ready = Playwright's webServer URL checks pass. Nothing to start by hand.

Do not run the e2e suite in parallel in one checkout (`workers: 1`; one server = one global game).

To look at the app by hand instead: three separate shell calls, per CLAUDE.md: `cd server && go build .`, then `./server` (http://localhost:8080), then curl. A process backgrounded in the same call as its probe dies.

## Doctor

`.claude/skills/verify/doctor.sh` — read-only: node_modules, go, chromium, card data, ports free. Run first when anything looks off. A stale `.pd-e2e-server` holding the port: kill that PID (`lsof -nP -iTCP:<port> -sTCP:LISTEN`), never by name.

## Drive

Run the one-journey proof (practice battle to its end, both viewports, ~40 s):

```sh
.claude/skills/verify/run.sh                      # e2e/verify-practice.spec.ts
.claude/skills/verify/run.sh e2e/run-screen.spec.ts   # any other spec from the feature map
```

What `verify-practice.spec.ts` does, as a player: Home (Practice disabled) -> "Auto-draft (test)" -> deck screen -> "Home" -> "Practice" -> opening coin flip -> drag Basics onto the board -> Ready -> each turn: evolve/bench by drag, drag the Energy Zone chip onto the Active, tap the Active card and an attack (else End Turn), answer "new Active" and optional-ability prompts, bot turns play themselves -> end screen (`end-screen`, `end-result`, `end-reason`, `end-score`) -> Back lands on the deck screen.

The play loop is `e2e/helpers/play.ts` (`playBattleToEnd`). Reuse it for any journey that needs a finished game. To add a journey for another feature: a new `e2e/verify-<name>.spec.ts`, using `test.use({ viewport })` per size and saving to `verify-evidence/<name>/<WxH>/`, then list it in `docs/feature-map.md`.

Stable handles: `data-testid` (`battle-board`, `my-hand`, `my-active`, `my-bench`, `my-energy`, `end-turn`, `active-card`, `active-sheet`, `sheet-attack`, `setup-intro`, `setup-ready`, `choice-prompt`, `choice-button`, `confirm`, `menu`, `end-screen`), `data-pick="hand:<i>"`, `data-spot`, `data-slot`; buttons by accessible name. Debug state: `GET /api/state` on the API port (read-only; the specs use it to decide moves and to check results).

Screen routes: no URL router. `/` = whichever screen the stored run implies; `/?battle` = the server's current game; `?replay=<i>`; `?deck=<code>` = shared deck. Seed a specific game with `POST /api/new {seed, preset|you|bot}` then open `/?battle`.

## Evidence

Proof = screenshots in `verify-evidence/practice/390x844/` and `.../1280x800/` (gitignored, kept by cleanup) plus the Playwright pass line. Expected files: `01-home-no-deck`, `02-deck-review`, `03-home-with-deck`, `battle-1-coin-flip`, `battle-2-setup-placed`, `battle-3-mid-game-your-turn`, `04-end-screen`, `05-back-to-deck`. Look at at least the end screen and the mid-game image; a green run with a broken-looking board is not a proof.

Standards: real user path (touch gestures, real server, no store setters). Capture the action and the resulting state, not just the final screen. Read the server's `/api/state` to confirm the outcome the screen claims. The only shortcut in the practice journey is Auto-draft (replaces the 20-pack draft; it is a visible test button). The bot's decks and seeds are random in practice mode, so games differ run to run; a failure with "prompt the play policy doesn't answer" means a new prompt kind needs handling in `helpers/play.ts`, not that the app is broken: read the `STUCK-*.png` it saves.

Mark something verified only if you ran it and saw the output.

## Cleanup

Playwright kills its server and Vite on exit. After a crash or kill: `doctor.sh` shows leftover ports; kill those PIDs only. `rm -f .pd-e2e-server .pd-e2e-prod-server` is safe. Do not delete `verify-evidence/`; `test-results/` is scratch.

## Other checks

`(cd engine && go test ./...)`, `(cd server && go test ./...)`, `npm run lint`, `npm run build`. Production-build leave/resume timing: `npm run test:e2e:prod`. Go source changes also need `npm run build:wasm` and the rebuilt `public/pd.wasm` committed (CI).
