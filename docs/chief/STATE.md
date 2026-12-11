# Chief state
Vision: docs/VISION.md (single player first since 2026-12-10) · Gauntlet design: docs/gauntlet.md
Rule: one milestone = one branch (mN-<name>) = one PR into main, in number order.
Phase: Build — M5 "Gauntlet (PvE roguelite) + new look" (branch m5-gauntlet, GitHub milestone 8, issues #145–#152)
Done-gate: on his phone he opens the preview, picks a starter, beats the first opponent, takes a reward and swaps out starter cards, loses a fight and replays it with one life fewer — all in the new look.
Owner direction 2026-12-10: decide autonomously, he judges each presentable iteration; only must-haves go to needs-you issues/PRs. Draft mode stays.
Merged: #145 #146 #147 #148 #153 #154, look = Playmat v2. In review: #149 menus (code-reviewer + taste-judge). Next: #151 gauntlet screens + #150 board after #149 merges → #152 reward+swap, #155 run over. #156 pre-existing e2e failures must be green before milestone PR.
Next action: merge #149 on review pass, then dispatch #151 and #150 in parallel.
Waiting on him: nothing
Open questions: docs/questions/M5.md (guesses, built cheap to change)
Old M5 "Every card works" is now M6 (GitHub milestone 3); its plan docs/chief/plan-every-card.html still applies there.
Cloud notes: project agent pocket-draft-engine isn't a type in cloud — dispatch backend-engineer told to read .claude/agents/pocket-draft-engine.md. Workers don't commit pd.wasm; chief rebuilds after each Go merge. Some printings are refused by /api/new "can't be played yet" — gauntlet decks use working cards only.
Updated: 2026-12-10
