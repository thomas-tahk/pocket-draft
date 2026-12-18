# Chief state
Vision: docs/VISION.md (single player first since 2026-12-10) · Gauntlet design: docs/gauntlet.md
Rule (owner, 2026-12-18): no milestone branches — each issue squash-merges into main once gated + CI green; unapproved player-visible work ships tagged "Early version". Milestone start = tag mN-start.
Phase: Shape — Gauntlet redesign after M5 play-test (docs/decisions/2026-12-13-m5-playtest.md). Battle board must mirror real Pocket from extracted game data, not screenshots.
Done-gate: on his phone he opens the preview, picks a starter, beats the first opponent, takes a reward and swaps out starter cards, loses a fight and replays it with one life fewer — all in the new look.
Owner direction 2026-12-10: decide autonomously, he judges each presentable iteration; only must-haves go to needs-you issues/PRs. Draft mode stays.
Live: M5 merged to main 2026-12-18 (5879a74) with Gauntlet tagged "Early version" on Home. Old Gauntlet design is replaced by the redesign.
Next action: after his PC check, brief the PC Claude session on static RE (findings only back via git); meanwhile write gauntlet redesign + plan; card-data fixes.
Waiting on him: PC setup check https://github.com/thomas-tahk/pocket-draft/issues/161 (then static RE on his gaming PC, findings back via git); PR 159 not to merge as is
Open questions: docs/questions/M5.md (guesses, built cheap to change)
Old M5 "Every card works" is now M6 (GitHub milestone 3); its plan docs/chief/plan-every-card.html still applies there.
Cloud notes: project agent pocket-draft-engine isn't a type in cloud — dispatch backend-engineer told to read .claude/agents/pocket-draft-engine.md. Workers don't commit pd.wasm; chief rebuilds after each Go merge. Some printings are refused by /api/new "can't be played yet" — gauntlet decks use working cards only.
Updated: 2026-12-18
