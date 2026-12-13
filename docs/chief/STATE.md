# Chief state
Vision: docs/VISION.md (single player first since 2026-12-10) · Gauntlet design: docs/gauntlet.md
Rule: one milestone = one branch (mN-<name>) = one PR into main, in number order.
Phase: Build — M5 "Gauntlet (PvE roguelite) + new look" (branch m5-gauntlet, GitHub milestone 8, issues #145–#152)
Done-gate: on his phone he opens the preview, picks a starter, beats the first opponent, takes a reward and swaps out starter cards, loses a fight and replays it with one life fewer — all in the new look.
Owner direction 2026-12-10: decide autonomously, he judges each presentable iteration; only must-haves go to needs-you issues/PRs. Draft mode stays.
Merged: #145 #146 #147 #148 #153 #154, #156 QR part. Look = Playmat v2 (+light variant, guess 19). #149 menus on branch i149-playmat-menus (worktree .claude/worktrees/agent-ab1706ebf276b224a), retry 2/2: commits a558c71 4086a48 8ca0243 done; remaining = a11y-keyboard:369 repeat-5 at 390, full e2e, retake light+dark screenshots. Then final code-review + taste-judge; leftovers become known issues, merge, then dispatch #151 + #150 in parallel → #152, #155.
Next action: resume #149 builder to finish gate + screenshots, final review, merge.
Waiting on him: nothing
Open questions: docs/questions/M5.md (guesses, built cheap to change)
Old M5 "Every card works" is now M6 (GitHub milestone 3); its plan docs/chief/plan-every-card.html still applies there.
Cloud notes: project agent pocket-draft-engine isn't a type in cloud — dispatch backend-engineer told to read .claude/agents/pocket-draft-engine.md. Workers don't commit pd.wasm; chief rebuilds after each Go merge. Some printings are refused by /api/new "can't be played yet" — gauntlet decks use working cards only.
Updated: 2026-12-12
