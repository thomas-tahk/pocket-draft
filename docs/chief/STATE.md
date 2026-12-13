# Chief state
Vision: docs/VISION.md (single player first since 2026-12-10) · Gauntlet design: docs/gauntlet.md
Rule: one milestone = one branch (mN-<name>) = one PR into main, in number order.
Phase: Build — M5 "Gauntlet (PvE roguelite) + new look" (branch m5-gauntlet, GitHub milestone 8, issues #145–#152)
Done-gate: on his phone he opens the preview, picks a starter, beats the first opponent, takes a reward and swaps out starter cards, loses a fight and replays it with one life fewer — all in the new look.
Owner direction 2026-12-10: decide autonomously, he judges each presentable iteration; only must-haves go to needs-you issues/PRs. Draft mode stays.
Merged: #145 #146 #147 #148 #149 #151 #153 #154, #156 QR part. Look = Playmat v2 (+light variant, guess 19). In flight (worktree agents, off m5-gauntlet): #150 board (i150-playmat-board, retry 2/2), #157 menu leftovers (i157-menu-leftovers, retry 2/2), #152 reward+swap (i152-reward-swap), #155 run over (i155-run-over). After merges: retake ALL built PNGs (home-*.png stale), fix #156 flake. Owner Qs for milestone report: highlight sheen narrowed in #149 (being restored in #150); menu tiles lost type-colour frame; invented copy.
Next action: merge #150/#157 after final round (leftovers → known issues); review #152/#155 when they land; then milestone end. Real-card-art screenshots at done-gate (verify-menus stubs CDN).
Waiting on him: nothing
Open questions: docs/questions/M5.md (guesses, built cheap to change)
Old M5 "Every card works" is now M6 (GitHub milestone 3); its plan docs/chief/plan-every-card.html still applies there.
Cloud notes: project agent pocket-draft-engine isn't a type in cloud — dispatch backend-engineer told to read .claude/agents/pocket-draft-engine.md. Workers don't commit pd.wasm; chief rebuilds after each Go merge. Some printings are refused by /api/new "can't be played yet" — gauntlet decks use working cards only.
Updated: 2026-12-12
