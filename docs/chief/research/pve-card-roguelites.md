# PvE card roguelites: what transfers to a 20-card gauntlet

Researched 2026-12-10 for the single-player gauntlet mode (fixed starter deck, fixed AI opponents, replace-only picks, no meta-progression).

Source quality key:
- **[P]** primary: developer or publisher page, official patch notes, developer interview.
- **[W]** wiki quoting game data (wiki.gg, Riot's LoR wiki, Fandom via search).
- **[S]** secondary: press, player forum, guide. Treat as opinion.
- **[calc]** my own arithmetic, not from a source.
- **[inf]** my inference.

Not fetchable (403/402): Fandom, GameSpot, TouchArcade, Medium, GameFAQs, Battle.net forums, Bulbapedia, Yugipedia. Items from those rest on a search-result summary only and are marked "(snippet)".

---

## 1. Hearthstone single-player runs (Dungeon Run family)

### 1.1 Dungeon Run (Kobolds & Catacombs, Dec 2017)

| Fact | Source |
|---|---|
| Hero starts with a **10-card** deck, the same fixed 10 every run per class. Dev: "the same specific ten cards that are carefully curated." | [P] https://www.shacknews.com/article/102003/hearthstone-devs-on-kobolds--catacombs-dungeon-run-and-more-from-blizzcon-2017 , https://news.blizzard.com/en-gb/article/21183937/hearthside-chat-with-dave-kosak-dungeon-runs |
| Prototype used a 30-card deck. New cards had little impact, so they cut it to 10 (reported). | [S] https://www.shacknews.com/article/102003/hearthstone-devs-on-kobolds--catacombs-dungeon-run-and-more-from-blizzcon-2017 (search summary of interview; the Shacknews text itself did not state the prototype size) |
| **8 encounters**, each harder than the last, drawn from a pool of 48. | [P] https://news.blizzard.com/en-gb/article/21183937/hearthside-chat-with-dave-kosak-dungeon-runs |
| After each win: choose 1 of 3 themed "buckets" of 3 cards (class-themed, e.g. Elementals, Dragons). Player takes one bucket's 3 cards into the deck. Duplicates allowed. | [P] https://news.blizzard.com/en-gb/article/21183937/hearthside-chat-with-dave-kosak-dungeon-runs , [W] https://hearthstone.wiki.gg/wiki/Dungeon_Run |
| Dev: "three picks of three cards from 12 possible buckets"; after each pick you see new buckets. Cards come from all of Hearthstone's history ("Wild"). | [P] https://www.shacknews.com/article/102003/hearthstone-devs-on-kobolds--catacombs-dungeon-run-and-more-from-blizzcon-2017 |
| Rounds 1 and 5: choose 1 of 3 random **Passives** (apply at match start, so they do not affect cards added later). Rounds 3 and 7: choose 1 of 3 **Treasures** (powerful, often cheap cards). Pool: 14 passives, 31 actives. | [W] https://hearthstone.wiki.gg/wiki/Dungeon_Run |
| Treasures are "too blatantly overpowered to see normal play", made for this mode. | [P] https://news.blizzard.com/en-gb/article/21183937/hearthside-chat-with-dave-kosak-dungeon-runs |
| Hero health: 15, **+5 per defeated boss**, 50 before the 8th. | [W] https://hearthstone.wiki.gg/wiki/Dungeon_Run |
| Player **always goes first**; the enemy gets **no Coin**. Final boss starts with 2 mana crystals. A **tie** sends you to another boss of the same level instead of ending the run. | [W] https://hearthstone.wiki.gg/wiki/Dungeon_Run |
| **Loss is permanent**: "You must start a new run with a new deck." | [P] https://news.blizzard.com/en-gb/article/21183937/hearthside-chat-with-dave-kosak-dungeon-runs |
| Dev framing: Dungeon Run is "a customizable version of Arena, where your picks have much more impact." Blizzard also said runs "play so fast, it doesn't feel bad to lose" (headline only; body not retrievable). | [S] https://www.invenglobal.com/articles/3434/interview-with-hearthstone-devs-ben-brode-yong-woo-about-new-expansion-pack-at-blizzcon-2017 (summary) , https://www.gamesradar.com/in-hearthstones-kobolds-catacombs-dungeon-runs-play-so-fast-it-doesnt-feel-bad-to-lose-says-blizzard/ (headline) |

**Boss design (fixed decks plus scripted rules).** Bosses are named, fixed-script opponents, many with a unique gimmick [W] https://hearthstone.wiki.gg/wiki/Dungeon_Run :
- A. F. Kay does nothing until turn 6, then floods 8/8s.
- Brimstone Warden starts with four Stone Golems.
- Ixlid has 20 health instead of the usual 50.
- Trapped Room's deck is mostly secrets (beat it by fatiguing it).
- Treasure Vault has no health or deck and cannot be lost to.
- Xol the Unscathed adds a different announced "Beam" each turn.
- Round 1 has 3 possible bosses; round 8 has 5 final bosses.

**What players said (all [S], older, treat as opinion):**
- First 5 or 6 bosses were never much of a challenge; last 1 or 2 "blow you out" and sometimes depend on your drafted deck. Monster Hunt "mostly fixed the difficulty curve, but it was very short." (snippet) https://gamefaqs.gamespot.com/boards/710060-hearthstone-heroes-of-warcraft/76566775
- A Battle.net thread complained final bosses were overtuned and RNG-reliant; Rumble Run was seen as better balanced than earlier runs; Monster Hunt's quests demanded about 40 games. (snippet) https://us.battle.net/forums/en/hearthstone/topic/20770626960
- Blizzard's own later description: early Dungeon Run had hero powers that unlock over time that "didn't work then" and were reworked for Dalaran Heist. [P] https://gamesbeat.com/how-hearthstones-team-made-tomb-of-terrors-a-fun-and-distinct-solo-mode/

### 1.2 Monster Hunt, Dalaran Heist, Tombs of Terror, Rumble Run

All [W] unless noted.
- **Monster Hunt**: 10-card starting deck, 8 bosses, health 10 +5 per boss to 45, same bucket/passive/treasure schedule as Dungeon Run, player first, no Coin. https://hearthstone.wiki.gg/wiki/Monster_Hunt
- **Dalaran Heist**: 5 chapters. Each hero has alternate starting decks (unlocked by defeating 5 and 10 bosses) and two alternate hero powers. Per-chapter "twists" change every fight (Ch. 4: every minion's Attack and Health swapped). A "Friendly Encounter" shop (Bartender Bob) offers 3-5 deck-modifying cards for 0-1 Gold, with 2 Gold to spend. Boss starts with 1/2/3 mana crystals on rounds 6/7/8. Tie lets you retry the round. https://hearthstone.wiki.gg/wiki/Dalaran_Heist
- **Tombs of Terror**: 10-card deck per hero, 8 bosses per chapter, per-chapter twist (e.g. Ch. 4: minions gain +1 Attack when damaged). Plague Lord final bosses **keep damage across attempts**. https://hearthstone.wiki.gg/wiki/Tombs_of_Terror
  - Dev confirmation: Plague Lords are about 300 health with persistent damage, so "a single loss no longer ends the attempt, and the fight becomes a multi-run effort." Dalaran Heist's shared boss pool caused repeat bosses when wings unlocked, so Tombs gave each wing unique bosses. [P] https://gamesbeat.com/how-hearthstones-team-made-tomb-of-terrors-a-fun-and-distinct-solo-mode/
  - Dev on tuning: boss mechanics "self-balance"; if one is too hard the team moves it later in the tombs when players have more treasures. Loot is not uniformly random: chests favor themed cards, some cards are guaranteed, and picking a loot type makes similar loot more likely later. Each Plague Lord switches between three hero powers at big thresholds, where the boss reloads its deck. [P] https://www.pcgamesn.com/hearthstone/tombs-of-terror-loot-bartender-bob
- **Rumble Run**: 8 rounds, hero 20 health +5 per boss. Boss health 10 +10 per boss to 80. **Boss deck sizes ramp 10, 13, 17, 28-29, then 30**. Rewards: bundle each round, Companion after rounds 2 and 4, neutral passive after round 6. A loss ends the run, a tie replays the round. https://hearthstone.wiki.gg/wiki/Rumble_Run
- Dev goal for the family: solo replayable content that is low-stress and does not need many new cards (Ayala). (snippet) https://www.gamespot.com/articles/blizzard-talks-hearthstones-kobolds-catacombs-rand/1100-6455573/

### 1.3 Duels (Oct 2020 to Apr 2024)

[W] https://hearthstone.wiki.gg/wiki/Duels
- **Fixed 16-card deck: 15 unique cards from your collection plus 1 Signature Treasure.** Choose 1 of 6 random heroes, 1 of 3 hero powers, 1 of 6 signature treasures.
- After each round (win or loss): pick 1 of 3 loot buckets; also passive treasures (after rounds 1 and 3) and active treasures (several later rounds).
- **3 lives**: run ends at 3 losses or 12 wins. +5 max health per round. Matchmaking by current win/loss record.
- Loot buckets were regrouped from "by effect type" to "by card set" in patch 25.0; mode ended 16 Apr 2024.
- Blizzard's official reason for ending it: shift resources to Traditional Hearthstone and Battlegrounds. No design critique stated. [P] https://hearthstone.blizzard.com/en-us/news/24033780/duels-runs-coming-to-an-end . Maintenance cost of re-balancing is fan speculation only. (snippet) https://blizzardwatch.com/2024/01/04/hearthstone-duels-mode-discontinued/

---

## 2. Legends of Runeterra: Path of Champions

| Fact | Source |
|---|---|
| Nodes: foe nodes (battle) and encounter nodes (modify deck: shop, healer, power, reinforcement). Paths diverge but all lead to the final boss. Nodes are hidden until reached except boss and hero-power nodes. | [W] https://wiki.leagueoflegends.com/en-us/LoR:The_Path_of_Champions_2.0 |
| Most adventures have two bosses: a **mini boss at the halfway point** (beating it **fully heals** you) and a final boss. Each campaign applies a rule/mutator to all enemies. | [W] same page |
| **Health carries over** between battles; heal via healer nodes, relics, in-game healing, Regen, or mini-boss heal. At 0 health you spend a Revive or lose the adventure. | [W] same page |
| **Revive**: redo the lost encounter at 100% health; lasts one campaign. Patch V5.3 changed revive health from 50% to 100%. | [W] same page; https://wiki.leagueoflegends.com/en-us/LoR:The_Path_of_Champions/Patch_History |
| Revive is a champion-progression unlock (Jinx level 7 per one guide); some relics can add starting revives. | [S] https://masteringruneterra.com/lor-path-of-champions-tips-and-tricks/ |
| **Early Loss Powers** (consolation power after an early failed run): V5.3 lowered trigger from "lost without winning 2 encounters" to "without winning 1", and made them a rerollable pool of random commons instead of a fixed 3. | [W] https://wiki.leagueoflegends.com/en-us/LoR:The_Path_of_Champions/Patch_History |
| Run start: choose 1 of 3 **Powers** (lost when run ends). After each fight: pick 1 of 3 cards to add (mandatory). Shops, Healers (cut cards, a later unlock), item nodes along the route. | [S] https://masteringruneterra.com/lor-path-of-champions-tips-and-tricks/ |
| **Items** attach to cards and apply to every copy of that card; items stack. Some have anti-synergy trade-offs. | [S] same |
| **Relics**: equipped before the run, 3 slots per champion, Common/Rare/Epic, max 3 copies each. | [P] https://support.riotgames.com/en-us/legends-of-runeterra/gameplay/relics-the-path-of-champions |
| **Rerolls** let you re-roll offered choices; "keep at least one for mandatory bad choices"; early choices matter most because they persist longest. | [S] https://masteringruneterra.com/lor-path-of-champions-tips-and-tricks/ ; mechanic confirmed [W] https://wiki.leagueoflegends.com/en-us/LoR:The_Path_of_Champions_2.0 |
| Difficulty: adventures rated 0 to 5 stars in half-star steps; players can bring low-level champs into high-level fights. Early adventures were made easier (Gangplank weakened, Karma toned down). | [W] https://wiki.leagueoflegends.com/en-us/LoR:Adventures ; [S] https://masteringruneterra.com/lor-path-of-champions-tips-and-tricks/ |
| Designer intent: PoC-exclusive cards give room for "pretty busted" effects that are fun in PvE; final boss uses a "suped up deck." | [P] https://www.invenglobal.com/articles/15620/riot-games-expands-universe-with-path-of-champions-roguelike-game-mode |

**Reported problems** (all [S]):
- Meta-progression is the main power curve (Legend Levels, star fragments). Fragment distribution is random and "widely criticized." https://masteringruneterra.com/lor-path-of-champions-tips-and-tricks/
- An early-failure penalty forcing a restart "isn't popular"; some powers get repeated and push one strategy; too-strong roguelite powers let players skip learning the game; a speed badge is awkward because animations and enemy turns count toward the clock. (snippet of a player blog) https://riwan.substack.com/p/lor-tpoc-wishlist-220524?s=w
- A 2.0 feedback post calls the curve a little grindy and says meta scaling makes you vastly overpowered vs the Galio boss. (snippet) https://medium.com/@dylantladd/path-of-champions-2-0-feedback-4f15db889737
- Riot shifted focus back to core PvP and PoC got fewer updates (June 2022). https://masteringruneterra.com/lor-path-of-champions-tips-and-tricks/

---

## 3. Fixed-size draft formats with win/loss caps

### 3.1 Hearthstone Arena and the Underground

- Pick 1 of 3 cards, 30 times, to make a 30-card deck. No copy limit. Original rule: ends at **12 wins or 3 losses**. [P] https://news.blizzard.com/en-gb/article/21792955/developer-insights-arena-with-kris-zierhut ; [W] https://hearthstone.wiki.gg/wiki/Arena
- Offers are not uniform: cards are grouped into win-rate buckets (7 for non-Legendary, 3 for Legendary at 10.4), a bucket is chosen by weighted randomness, then 3 cards drawn from it. Class cards get +100% weight, neutral Classic/Basic -50%, spells and weapons +75%. Update 11.2 added overlapping buckets because "the variety of picks isn't as diverse as we would like it to be." [P] https://news.blizzard.com/en-gb/article/21792955/developer-insights-arena-with-kris-zierhut
- **Current (patch 32.4, 2 Jun 2025):** the Arena is now 5 wins or 2 losses. The **Underground** (12 wins or 3 losses, unlocks after 7 Arena wins, 2 tickets) adds **Redraft on Loss: after each loss you draft 5 new cards "the same way as your original deck" and may swap any into your 30-card deck or keep it.** [P] https://www.bluetracker.gg/hearthstone/topic/us-en/24208800-hearthstone-arena-expands-with-new-underground-mode/ ; [W] https://hearthstone.wiki.gg/wiki/Arena
- Underground matchmaking is by current-run record, not skill rating. [P] same Blue Tracker post.
- Stats: with p = 0.5, expected wins in a 12/3 run are about 3; the break-even for the entry fee is roughly a 69-70% win rate; matching by record compresses variance. [P/analysis] https://www.gamedeveloper.com/design/the-math-of-hearthstone-part-ii-arena-the-american-dream-
- Draft start variants Blizzard has used: guaranteed Rare+ at picks 1/10/20/30, then "Legendary first", then "Legendary plus at least three supporting cards." [W] https://hearthstone.wiki.gg/wiki/Arena

### 3.2 MTG Arena

- **Quick Draft**: draft vs bots, 40-card deck, ends at **7 wins or 3 losses**. [P] https://magic.wizards.com/en/news/mtg-arena/mtg-arena-formats
- **Jump In!** (constructed-side, no cap): pick **2 packets of 20 cards** (12 nonland + 8 lands per one secondary source) to form a 40-card deck, first from 3 options then from 3 more constrained by your first packet's colors. Each packet has slots with weighted alternate cards (mostly 50/50, some 80/20 or 67/33) so the "same" packet varies. First win gives a card reward; you may play unlimited games and resign. [P] https://magic.wizards.com/en/articles/archive/magic-digital/jump-packets-update-dominaria-united-2022-08-31 ; 12+8 split [S] https://draftsim.com/mtg-arena-jump-in/ (snippet)
- Jump In's offer rule guarantees variety: at least one never-picked packet, one mono and one multicolor option, no two sharing a color identity; second-pick options are constrained to be coherent with the first. [P] same WotC post.

---

## 4. Slay the Spire, Monster Train, Inscryption, Balatro: patterns for a FIXED deck

### Slay the Spire
- Pick 1 of 3 cards after a fight, **skippable**; the deck-building tension is "when to skip additions, and when to pay to remove cards." [S] https://en.wikipedia.org/wiki/Slay_the_Spire
- Rest site: Rest heals **30% max HP** or Smith **upgrades one card**. [W] https://slaythespire.wiki.gg/wiki/Rest_Site
- Shop card removal: **75 gold, +25 each purchase**, once per visit. [W] https://slaythespire.wiki.gg/wiki/Merchant
- Elite: optional harder fight with a **guaranteed relic** plus 25-35 gold and a card reward; Ascension raises elite damage (A3), health (A8), moveset (A18). [W] https://slaythespire.wiki.gg/wiki/Elite
- Relics are permanent run buffs outside the deck (max HP, energy, etc.). [S] https://en.wikipedia.org/wiki/Slay_the_Spire
- Data practice (GDC 2019, Anthony Giovannetti): instrument every run; underpowered cards = not picked, overpowered = too frequent in winning decks; correct for survivorship bias by conditioning win rate on the floor a card was acquired. [S] https://teemo.dev/game-design/slay-the-spire/systems/telemetry-analytics-and-balance-method/ . The same page's numeric thresholds (e.g. "skip rate above 45%") are the author's reconstruction, not Mega Crit's numbers; ignore them.

### Monster Train
- Difficulty via 25 Covenant ranks, unlocked sequentially. Rank 1: stronger foes and extra random cards in starting deck; rank 2: Deadweight cards in start deck; rank 16: purge at merchants costs 20% more. [S] https://monster-train.fandom.com/wiki/Covenant_Ranks (snippet; also search result summary)
- Monster Train 2: 11 ranks (0-10); rank 3 raises reroll cost 50% and makes purge cost scale 50% faster; rank 9: pyre takes 30% damage at start. [W] https://monstertrain2.miraheze.org/wiki/Covenant_Ranks
- Every card can be upgraded; players advise "focus on a few cards, give them your best upgrades, purge dead weight." [S] same snippet.

### Inscryption (Act 1)
- Four randomly generated maps with Slay-the-Spire-like pathing; encounters include card battles, adding or removing cards, and consumables. [S] https://en.wikipedia.org/wiki/Inscryption
- **Two-strikes rule**: losing **twice on one map**, or **once in a boss battle**, ends the run (the character becomes a "death card" that can appear in later runs). [S] same page.

### Balatro
- Fixed **52-card** base deck that you modify in place (add, enhance, copy, destroy) via Tarot/Spectral cards; **Jokers are held outside the deck in limited slots** and are the main scoring lever; vouchers give permanent upgrades. [S] https://en.wikipedia.org/wiki/Balatro
- Run = **8 antes x 3 blinds** (Small, Big, Boss). Small/Big can be **skipped** for a tag (forfeiting reward and shop); **Boss Blind cannot be skipped**; boss blinds apply rule changes (debuff a suit, one hand only, hand size -1). Rewards $3/$4/$5. [W] https://balatrowiki.org/w/Blinds_and_Antes
- LocalThunk's own timeline: first prototype had no Jokers and no blind selection; upgrades were random card enhancements; Jokers and boss blinds came in Feb 2022; skip tags in July 2023; ascension system planned for 1.0. [P] https://localthunk.com/blog/balatro-timeline-3aarh
- LocalThunk said tracking all 52 cards as the main thing was too complicated, so Jokers shifted focus to about five items. (snippet of podcast transcript) https://sozai.app/transcript/balatro-creator-localthunk-inspirations-jokers/

---

## 5. Other fixed-deck / solo-mode references

- **Gwent: Rogue Mage (Jul 2022)**: map pathing, add cards by exploring, a loss resets to a basic deck, sessions designed to last up to about an hour. [S] https://www.imore.com/cd-projekt-red-reveals-gwent-rogue-mage-roguelike-expansion (snippet). Reviewer: indistinguishable from many roguelike card games, players "soon face the same enemies repeatedly", randomness reduces puzzle quality, only two extra starter decks and some spells as permanent unlocks. [S] https://www.thegamer.com/gwent-rogue-mage-expansion-cdpr-weird-release/
- **Pokémon TCG Pocket Solo Battles**: fixed preset opponent decks per expansion, 4 tiers (Beginner, Intermediate, Advanced, Expert); first-time rewards (Pack Hourglasses, Shinedust, Shop Tickets) plus optional battle tasks (e.g. win using a Lightning attack). Complaint: finishing all stages gives no capstone reward; no story mode or new content planned. [S] https://gamerant.com/pokemon-tcg-pocket-solo-battles-reward-secret-trainer/ ; https://www.serebii.net/tcgpocket/solobattles.shtml . Nothing found on how the Pocket bot plays. No standalone roguelite mode exists there.
- **Yu-Gi-Oh Master Duel Solo Mode**: themed "Gates" with scripted CPU duels using the featured deck; each duel pays different rewards for a **loaner deck** vs your own. [S] search summary of https://yugipedia.com/wiki/Solo_Mode (page 403). Not a roguelite.
- **Not found**: Marvel Snap has no PvE roguelite, and I found no primary source on Duel Links Gate design.

---

## 6. Run-length arithmetic for coin-flip games [calc]

Chance of finishing an 8-fight gauntlet, if each fight is won with probability p and a loss means retrying (so you may lose up to L fights in total across the run). Computed with the negative binomial; fights assumed independent.

| p (per-fight win) | L=0 (permadeath) | L=1 | L=2 | L=3 |
|---|---|---|---|---|
| 0.5 | 0.4% | 2.0% | 5.5% | 11.3% |
| 0.6 | 1.7% | 7.1% | 16.7% | 29.6% |
| 0.7 | 5.8% | 19.6% | 38.3% | 57.0% |
| 0.8 | 16.8% | 43.6% | 67.8% | 83.9% |
| 0.9 | 43.0% | 77.5% | 93.0% | 98.1% |

Reading: with permadeath, even a 80%-per-fight deck clears only about 1 run in 6. Three spare lives take that to about 84%. Same arithmetic as Arena's 3-loss rule (negative binomial, https://www.gamedeveloper.com/design/the-math-of-hearthstone-part-ii-arena-the-american-dream-).

---

## 7. What transfers to a 20-card, 2-copy, coin-flip-heavy game

Ranked. Items touching rules or what the player sees need an owner decision per `CLAUDE.md`.

1. **A lives pool, not permadeath.** Duels 3 lives, Arena/Underground 3 losses, LoR Revive, Inscryption two strikes per map. Dungeon Run's one-loss end was the family's main complaint at the final bosses. Section 6 shows permadeath on 8 coin-flip fights is near-unwinnable. Suggest 2-3 lives per run, and on a loss retry the same fixed opponent (LoR "redo the encounter").
2. **Make the loss itself a deck edit (Redraft on Loss).** Underground gives 5 new cards after each loss, swappable into the fixed 30. For 20 cards use a smaller offer (for example 2-3 cards swap-in). The loss becomes a repair opportunity, which counters "it was only the coin."
3. **Replace-only picks: every offer pairs "take this" with "cut one."** Duels (16 fixed), Underground (swap), Balatro (modify in place) all keep size constant. Dungeon Run's add-to-deck model grows 10 to about 28 and does not apply. Show the card being displaced at pick time so the choice is a trade, not an addition.
4. **Put some power outside the 20 slots.** Treasures/passives (Hearthstone), relics (LoR), Jokers and vouchers (Balatro), StS relics. Run-wide modifiers that do not consume a deck slot give progression without breaking the 20-card limit. Check each against the rules docs before proposing; owner decides what counts.
5. **Short run: about 8 fights.** Dungeon Run, Monster Hunt, Rumble Run all 8; Balatro 8 antes; Rogue Mage sessions about 1 hour. Blizzard's argument: fast runs make losing feel cheap. Keep each fight short and avoid the 40-game quest grind complaint.
6. **Player-favouring coin handling.** In the Dungeon Run family the player always goes first and the enemy gets no Coin. Pocket's coin-flip swing is large; a gauntlet could fix first player or weight flips. Rule-interpretation and fairness call for the owner.
7. **Fixed boss decks with one telegraphed twist rule each.** Dungeon Run bosses (A. F. Kay waits until turn 6; Brimstone Warden starts with four golems), Dalaran/Tombs chapter twists, Balatro boss blinds, LoR campaign mutators. A single clear gimmick is learnable and fair with fixed, scripted opponents. Blizzard tunes by moving a mechanic earlier or later in the run, not by rewriting it.
8. **Persistent boss damage as the second chance on the final fight.** Tombs of Terror Plague Lords keep about 300 health across attempts, turning a loss into progress. Pocket analogue (for example a boss that starts a point down after a loss) changes a match rule; owner decision.
9. **Curve: avoid "trivial then spike."** GameFAQs-era complaints: bosses 1-6 trivial, last 1-2 unfair; Rumble Run's boss deck-size ramp (10, 13, 17, then full) and Monster Hunt's flatter curve were praised. Ramp opponent quality gradually. Place the hardest mechanic late and the mini-boss mid-run, as LoR does.
10. **Offers must be coherent, not uniform.** Hearthstone buckets weighted by win rate, Tombs loot with guaranteed/themed cards, Jump In's rule of at least one new and one mono/multi option with color-constrained second picks. For a 2-copy cap, never offer a third copy and bias toward the deck's energy types.
11. **A few capped rerolls per run.** LoR rerolls; advice is to save one for forced bad choices. Reduces variance in offers without adding power. Make them run-scoped (LoR's come from meta Legend Levels, which you do not want).
12. **Mid-run rest/heal node with a swap or upgrade option.** StS rest (30% heal or smith one card), LoR healer/mini-boss full heal. If health does not persist in Pocket, the same slot works as a free swap offer.
13. **Optional elite fights for a bigger reward.** StS elites give a guaranteed relic; players choose the risk. Gives route choice without more content types.
14. **Unique bosses per stage and a larger pool.** Dalaran Heist's shared pool caused repeat bosses; Rogue Mage reviewers complained about facing the same enemies. Draw each fight from distinct fixed decks.
15. **Log pick and win data per offer.** StS conditions on floor-of-acquisition to avoid survivorship bias. Log picks, skips, and fight results per node from day one so tuning is data-driven, not anecdotal.

Do not copy:
- Meta-progression power (LoR Legend Levels, relic slots, star fragments): criticized for random distribution and for letting players over-power content, and out of scope.
- A completion cliff with no payoff: Pocket's own Solo Battles were criticized for having no capstone. Give the final boss a visible end state.
