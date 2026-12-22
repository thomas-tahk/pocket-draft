# Early-version play-test (owner, 2026-12-19, desktop)

## Feedback
- Crimson/cream palette: not a fan, but lower priority than the rest.
- Sheen on every card makes none special.
- Drafting got worse: the drafted list is always open on the right and takes the space. It must collapse/expand freely and not be there from the start. The choices belong front and center.
- Some images broken; hover preview too far right; hover works on some cards and not others, and can show while the card's own image is broken.
- Battle: every visible card must be readable without acting on it, friendly and enemy (not enemy hand or deck). Copy the real game.
- Battle layout must not change with window size. Active beside Bench on wide windows is wrong; the small-window layout is roughly right.
- Wants hover text on battle UI elements, and clearer cues for flow, sequence and what to do, in and out of battle.
- Draft pool far too small.
- No energy choice noticed before or between battles (draft and Gauntlet).
- Runs too short; swaps almost binary; too little power growth for either side; too little variety within an act and between battles.
- Later: simulations to find the best decks.

## Answers
1. **Sheen:** only ex and special-art cards, and only on hover.
2. **Special art:** appears in drafts as a rare cosmetic version.
3. **Energy:** editable before every battle in both modes (replaces "locked after drafting", 2026-10-18). It must be hard to miss: he drafted several times and never noticed the current picker.
4. **Run:** the deck carries from act to act, never reset. Starting from either a drafted or a prebuilt deck was explained to him afterwards; not yet confirmed.
5. **Swaps:** more customizable, and the count varies instead of always 2 (or 4). NOT a rebuild of all 20 between fights: "crazy and way too much".
6. **Modifiers:** fights come in tiers: normal, challenge, boss. Very simple modifiers on normals are fine; more interesting ones per tier, scaled sensibly.
7. **Palettes:** up to 7 or 8 options, never more, best first.

Reverse engineering is for exact details: engine correctness, cards, sequencing, presentation and UI/UX flow. Not a 1:1 source rebuild.

## Added the same day, from demoing to an engineer friend
- Draft deckbuilding makes it too easy to lock in bricked cards: evolutions whose line is incomplete do nothing, and nothing says so.
- Wants good reminders, cues and indicators, maybe some automation or filtering, so evolution lines are chosen properly before the deck is locked in.
- Evolution-line help in draft deckbuilding: mix of mockups A, B and C approved ("1 ok", 2026-12-20).

## Answers, 2026-12-20
**Gauntlet lives:** lives that refill each act make no sense, and 3 lives over the run is still too forgiving. Instead: **1 life plus one Second Wind**. The first loss triggers a Second Wind, a big power-up chosen from a choice or event; the next loss ends the run. Choice vs fixed boost is still open.

**Rule edge cases:**
1. Bench damage gets no Weakness bonus.
2. Self-damage gets no Weakness bonus.
3. "Can't attack / retreat / less damage" effects usually end when the Pokémon goes to the Bench. For evolving he isn't sure (evolving generally clears Special Conditions). Settle this from real game logic.
4. "Protected from effects" does not stop attack damage, unless the text also protects from damage or attacks.
5. A random Bench hit that lands on a protected Pokémon is wasted. He thinks so but isn't sure; settle it from game logic.
6. "Extra Energy" means beyond the attack's cost. Example: Mega Lucario ex Fighting Pulse does 90, or 140 with at least 1 extra [F] (cards.json agrees).
7. Mew ex Genome Hacking (A1a-032 and reprints) pays only its own cost. The newer Mew ex (C1-057, Secret Guidance) doesn't copy attacks.
8. No counter-damage on a KO unless a card says so (Rocky Helmet, some Abilities, "if attacked next turn" attack text).

Niche interactions should come from the real game's logic: reverse engineering, https://github.com/thomas-tahk/pocket-draft/issues/161.

**Palette:** prefers Midnight Arena (dark). Daylight Sky stays as an option for players who prefer it.
