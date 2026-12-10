# Chief state
Vision: docs/VISION.md (single player first since 2026-12-10) · Gauntlet design: docs/gauntlet.md
Rule: one milestone = one branch (mN-<name>) = one PR into main, in number order.
Phase: Build — M5 "Gauntlet (PvE roguelite) + new look" (branch m5-gauntlet, GitHub milestone 8, issues #145–#152)
Done-gate: on his phone he opens the preview, picks a starter, beats the first opponent, takes a reward and swaps out starter cards, loses a fight and replays it with one life fewer — all in the new look.
Owner direction 2026-12-10: decide autonomously, he judges each presentable iteration; only must-haves go to needs-you issues/PRs. Draft mode stays.
Build order: #145 decks+sim+botEnergy, #147 run logic, #148 look mockups, #153 verify skill (running) → #154 battle plumbing + #146 decks after #145 → #151 gauntlet screens (current tokens) → #152 reward+swap, #155 run over; look pick → #149 menus → #150 board. Rules v1.1 after fable plan review.
Next action: review returning workers; dispatch #146 after #145 merges, #149 after look pick.
Waiting on him: nothing
Open questions: docs/questions/M5.md (guesses, built cheap to change)
Old M5 "Every card works" is now M6 (GitHub milestone 3); its plan docs/chief/plan-every-card.html still applies there.
Cloud notes: project agent pocket-draft-engine isn't a type in cloud — dispatch backend-engineer told to read .claude/agents/pocket-draft-engine.md. Workers don't commit pd.wasm; chief rebuilds after each Go merge. Some printings are refused by /api/new "can't be played yet" — gauntlet decks use working cards only.
Updated: 2026-12-10
