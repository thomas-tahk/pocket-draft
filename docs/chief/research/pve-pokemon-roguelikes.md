# PvE gauntlet research: what Pokémon's roguelike and solo content teaches a 20-card Pocket gauntlet

Researched 2026-12-10 for the single-player roguelite gauntlet idea (fixed AI opponents, partial picks between fights, no meta-progression).

## How to read the citations

- **[F]** = I fetched the page (or PDF, or source file) and read it.
- **[S]** = only seen in a web-search result summary; the page itself was not opened. Treat as lower confidence.
- **Source blocks that limited this research:** Bulbapedia returns 403 (Cloudflare) to every fetch, so Bulbapedia is cited only as [S]. The official PokéRogue wiki (`wiki.pokerogue.net`) and GameFAQs also returned 403. Where possible I read PokéRogue's source code on GitHub instead.
- **Things I could not find:** how Pocket's Solo Battle AI actually decides (no source documents it), and any official Pocket page defining "Solo Battle" rules. See "Gaps" at the end.

---

## 1. Battle Frontier family (Gen 3 Emerald, Gen 4 Platinum/HGSS, Battle Maison, Battle Tree)

### Common skeleton
- Every Frontier facility is a **run of 7 battles** against trainers, then you may stop. [F] https://www.serebii.net/emerald/factory.shtml ("Battles come in streaks of seven"); Platinum says the same ("done in streaks of 7"). [F] https://www.serebii.net/platinum/battlefactory.shtml
- Each facility has a **Frontier Brain** boss who replaces a normal trainer at a streak milestone: Emerald Factory Head Noland at 21 battles (silver symbol) and 42 (gold). [F] https://en.wikibooks.org/wiki/Pok%C3%A9mon_Emerald/Battle_Frontier ; https://www.serebii.net/emerald/factory.shtml
- Brain thresholds differ per facility (Tower: 35 / 70 battles, Arena: 28 / 56, Palace and Factory: 21 / 42; Dome counts tournaments; Pyramid counts ascents). [F] https://en.wikibooks.org/wiki/Pok%C3%A9mon_Emerald/Battle_Frontier
- Platinum/HGSS Brains (e.g. Thorton, Palmer) appear on the 21st and 49th consecutive battle; the regular trainers never appear in those slots. [F] https://www.serebii.net/platinum/battlefactory.shtml ; [S] https://www.serebii.net/heartgoldsoulsilver/battletower.shtml
- Brain teams can be **fixed**: BDSP data says Palmer always uses the same three Pokémon (any order); at 49 he brings legendaries. [S] https://altissimo1.github.io/Main-Series/BDSP/battle-tower.html (summary only). Emerald Factory Head Noland's team is random. [F] https://www.serebii.net/emerald/factory.shtml
- Bag items are banned and Pokémon are healed after every battle (Battle Tree / Maison). [S] https://www.pokemon-france.com/en/guides/sun-and-moon/battle-tree/ ; Maison: [S] https://bulbapedia.bulbagarden.net/wiki/Battle_Maison

### Battle Factory (the closest Pokémon analogue to "partial picks between fights")
- You cannot use your own Pokémon. You are offered **6 random rentals, pick 3**. [F] https://www.serebii.net/emerald/factory.shtml
- **After each win you may swap one of your rentals for one of the defeated trainer's** (Emerald: without seeing its stats first; Platinum: you pick from the 3 you just faced). [F] https://www.serebii.net/emerald/factory.shtml ; https://en.wikibooks.org/wiki/Pok%C3%A9mon_Emerald/Battle_Frontier ; https://www.serebii.net/platinum/battlefactory.shtml
- You get a **hint about the next opponent**: its most common type plus a "style" message from its move categories (stat-boosting, status, endurance, risky...). [F] https://altissimo1.github.io/Main-Series/RSE/battle-factory.html
- **Scaling is two knobs, both tied to how long you have survived:**
  - IVs of rentals/opponents rise by battle number: 3 (battles 1-7), 6, 9, 12, 15, 21, then 31 at 43+. [F] https://altissimo1.github.io/Main-Series/RSE/battle-factory.html
  - The number of "powerful" rentals offered in a fresh draft rises with your total swaps: 0 at 0-14 swaps, 1 at 15-21, 2 at 22-28, 3 at 29-35, 4 at 36-42, 5 at 43+. [F] https://www.serebii.net/emerald/factory.shtml (same table on https://altissimo1.github.io/Main-Series/RSE/battle-factory.html). Swapping therefore doubles as a progression currency.
- Opponent generation rules: no duplicate species or held items on a team; the first trainer never uses a species from your draft; later trainers avoid the previous trainer's species. [F] https://altissimo1.github.io/Main-Series/RSE/battle-factory.html
- Battle Points per win rise 3, 3, 4, 4... capped at 15; beating Noland adds 10. [F] https://altissimo1.github.io/Main-Series/RSE/battle-factory.html

### Battle Tower / Tree / Maison scaling
- Tower opponents get stronger with each set of 7 battles ("the power of the Pokémon used by the Trainers increases every set"); each NPC trainer is eligible only for certain battle ranges and draws 3 (singles) Pokémon at random from a fixed per-trainer set list with fixed EVs/IVs/Nature. [S] https://altissimo1.github.io/Main-Series/BDSP/battle-tower.html ; https://bulbapedia.bulbagarden.net/wiki/List_of_Battle_Tower_Trainers_(Generation_IV)
- Battle Tree: normal courses end after 20 wins with a "Battle Legend" (Red/Blue); beating that unlocks a Super course with no cap where Legends return at battle 50. [S] https://bulbapedia.bulbagarden.net/wiki/Battle_Tree ; [F] https://www.smogon.com/forums/threads/battle-tree-discussion-and-records.3587215/page-16
- Battle Maison: no streak cap; Chatelaine bosses per format, normal course ends after 20 (boss fought), Super course appears at 50; you may stop any time with no cost. BP is paid immediately per win, spent at prize corners. [F] https://www.serebii.net/pokearth/kalos/battlemaison.shtml ; [S] https://bulbapedia.bulbagarden.net/wiki/Battle_Maison

### Battle Tents (Emerald)
- Three tents each run **3 battles**; Slateport's is the Factory-style tent (pick 3 of 6 level-30 rentals, swap after a win). Reward is one item for winning all three, no EXP or money. Single battles only. [S] https://pokemon.fandom.com/wiki/Battle_Tent ; https://bulbapedia.bulbagarden.net/wiki/Battle_Tent
- Tents are the best precedent for a **short, low-stakes gauntlet**: 3 fights, one prize.

### Facility "rule twists" (Emerald)
- Palace (you do not choose moves), Arena (no switching, judged after 3 rounds), Pike (pick one of 3 curtains per room, random events), Pyramid (dark maze, items lost on defeat), Dome (16-trainer bracket where you can view opponents' Pokémon and moves between rounds). [F] https://en.wikibooks.org/wiki/Pok%C3%A9mon_Emerald/Battle_Frontier

---

## 2. PokéRogue

Primary source: the repo README calls it "heavily inspired by the roguelite genre". [F] https://github.com/pagefaultgames/pokerogue (code AGPL-3.0, docs CC-BY-NC-SA).

### Run structure (read from source)
- Classic mode is 200 waves; final wave is 200. Every wave that is a multiple of 10 is a boss (`waveIndex % 10 === 0`). [F] https://raw.githubusercontent.com/pagefaultgames/pokerogue/beta/src/game-mode.ts
- Gym-leader trainer fights are on waves where `waveIndex % 30 === 20` by default (20, 50, 80...), or `% 30 === 0` with the "offset gym" flag; other non-X1 waves can roll a trainer by an arena chance. [F] same file.
- Classic: 200 waves, gym leaders at 20/50/80/110/140/170, Elite Four 180-183, Champion 190 (DeepWiki, code-derived), biomes change every 10 waves and the change heals the team; Classic starts at level 5 with 1000 money; starter cost cap is 10. [S] https://deepwiki.com/pagefaultgames/pokerogue/5.1-game-modes ; https://pokeroguewiki.com/classic-mode/
- Beating wave 200 unlocks Endless. [S] https://pokeroguewiki.com/classic-mode/
- Daily Run is a seeded 50-wave mode with trainers on fixed waves (5, 15, 20, 25...) and no shopping after waves (money only for rerolls). [F] game-mode.ts above (`isDaily`, `hasNoShop`, final wave 50); [S] https://pokeroguewiki.com/classic-mode/

### Rewards between waves
- After a wave the player sees a **reward selection with 3 options by default** (`new NumberHolder(3)`, raisable by modifiers). [F] https://raw.githubusercontent.com/pagefaultgames/pokerogue/beta/src/phases/select-modifier-phase.ts
- **Reroll cost** = `ceil(wave / 10) * 250 * 2^rerollCount` (base 250; 50/125/300/750/2000 per rarity tier when "lock rarities" is on). So rerolls get dearer with wave and with every reroll on the same screen. [F] same file.
- Money reward formula `(10 * wave + 175) ^ (1 + 0.005 * waveSet)`; advice is to bank rerolls for Elite Four/Champion/final boss. [S] https://pokeroguewiki.com/classic-mode/ ; https://wiki.pokerogue.net/gameplay:mechanics

### Roster growth
- Starters are bought with a **10-point budget** (each species has a cost). Wild Pokémon can be caught during the run. [S] https://wiki.pokerogue.net/gameplay:mechanics ; https://pokeroguewiki.com/classic-mode/
- Meta-progression is heavy and out of scope for us: candy from catches and friendship reduces starter cost, unlocks passives and egg moves; gacha machines give eggs. [S] https://github.com/pagefaultgames/pokerogue/pull/4947 ; https://pokeroguewiki.com/candies/

### Loss
- On a loss, if the "enable retries" setting is on, the game offers **retry from the start of that wave**: it reloads the saved session and re-runs the encounter. Declining ends the run. Victory skips the prompt. [F] https://raw.githubusercontent.com/pagefaultgames/pokerogue/beta/src/phases/game-over-phase.ts

### What players praise and criticise (all [S], older threads; low confidence)
- Praise: polish, snappy feel, game-speed settings, fun of unlocking starters. https://discardpile.pika.page/posts/pokerogue-and-indie-endless-games
- Criticism: long unlock grind (hidden abilities, egg moves, shinies), RNG-heavy balance ("basically requires" EXP Charms early), the final boss feeling unfair, a new player struggling to finish Classic. https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/PokeRogue ; https://www.smogon.com/forums/threads/pokerogue-thread.3743320/page-2
- Developer unease about addictive design and gacha in the Discard Pile quote. https://discardpile.pika.page/posts/pokerogue-and-indie-endless-games

---

## 3. Emerald Rogue, Run & Bun, Radical Red, Nuzlocke

### Emerald Rogue (Pokabbie)
- Hub area to prep, then "Adventures" down a branching route map. After a set of routes you meet a gym leader; the run ends after 8 gyms, Elite Four and Champion, win or lose. [S] https://romhackhub.com/hacks/pokemon-emerald-rogue/ (third-party; exact route cadence unverified). A fainted Pokémon is gone, and the run ends when you lose all of them. [S] same.
- v1.1 added an **Adventure Map** to show upcoming encounters so you choose a path (Calm / Average / Tough routes; rest stops split into Full, Shops, Battle Prep). [F] https://www.pokeporto.com/pokemon-emerald-rogue-changelog/
- v1.1 **pre-gym NPC statue reveals the upcoming leader**: free on Easy, increasingly expensive on Average, unavailable on Hard. [F] https://www.pokeporto.com/pokemon-emerald-rogue-changelog/
- v1.3: mini-boss trainers **offer one of their Pokémon as a reward**; Dark Deal offers one of three Charms for a random Curse; Lab revives fainted Pokémon at risk of a Curse. TM shop stock is re-rolled each run. [F] same page.
- Gym leaders have a rising **level cap**; a pre-gym NPC levels you to the cap. v2.0 added leaders/E4/Champions from all 9 generations; a hub house configures which are enabled; "Gauntlet" mode lets you build a team then face all trainers at level 100. [S] https://www.pokeporto.com/pokemon-emerald-rogue-changelog/ (version notes fetched) and https://romhackhub.com/hacks/pokemon-emerald-rogue/ (modes, summary only).
- Hub currency comes from quests; **permanent unlocks carry between runs** (the meta-progression we are excluding). [F] https://www.pokeporto.com/pokemon-emerald-rogue-changelog/

### Run & Bun (dekzeh)
- A difficulty hack of Emerald (not a roguelike): gym leaders get at least one powerful Legendary; bag inaccessible in trainer battles; Set battle style; **soft level cap** that moves up when you beat the next boss; gym leaders heal your party before the fight. [S] https://nuzlockeatlas.com/run-and-bun/ ; https://www.runlocke.com/docs/run-bun ; https://gamerant.com/pokemon-emerald-mods-run-bun-nuzlocke/
- The fixed gym ladder, with a published ace and cap for each leader (e.g. Brawly cap 21, Juan cap 91), lets the community plan around it. [S] https://www.runlocke.com/docs/run-bun

### Radical Red
- Difficulty is chosen as a mode: Normal, Hardcore (separate boss teams: 153 boss fights, 82 banned moves for the player, soft level caps, bosses with max IVs/optimised sets), Restricted, Easy. [F] https://github.com/mbro2010/RadicalRed (unofficial community toolkit, not the developers' page)
- Boss levels scale to your highest party member (646 of 779 Hardcore boss Pokémon). [S] same repo via search summary.
- Culture: published boss team lists and level caps are normal; players treat the fixed ladder as the puzzle. [S] https://nuzlocketracker.org/guides/radical-red-hardcore

### Nuzlocke
- Two original rules: capture only the first Pokémon met in each area; a fainted Pokémon is dead and released. Created by Nick Franco in winter 2010 on Pokémon Ruby; the community named it. [F] https://www.nuzlocke.com/about/
- Everything else (level caps, no items, set mode, nickname clause) is community-added "clauses". [S] https://mypokepanion.com/en/nuzlocke/wiki/rules-and-clauses/
- Takeaway: **players voluntarily adopt harsher rule sets on top of a fixed opponent ladder**. This is the "challenge culture": optional constraints, not a hardcoded difficulty.

---

## 4. VGC (official Play! Pokémon rules, handbook last revised 2026-05-21)

All from the official VGC Tournament Handbook PDF. [F] https://mcdn.pokemon.com/pokemon-prod/raw/upload/v1/live/static-assets/content-assets/cms2/pdf/play-pokemon/rules/play-pokemon-vgc-tournament-handbook-en.pdf (I decoded the PDF text locally; section numbers below are the handbook's.)

- **Bring-N, pick-4:** a Battle Team has 4 to 6 Pokémon depending on format (§2.1); each competitor selects 4 from their Battle Team to battle with, and the selection order sets the leads (§4.1). The team must stay unchanged for the whole competition (§2.1).
- **Open team list (2026 season):** each player submits a list (species/form, ability, held item, all known moves, Tera Type, stat alignment). "All Pokémon information provided on the team list will be made available to the opponent" except Speed etc. (§2.5, §2.5.1). Lists are exchanged once both players connect and "can be reviewed and referenced at any point throughout the match" (§4.3).
- **Team Preview:** 90-second limit; notes are allowed during Team Preview (§4.3.1, §3.7).
- **Best-of-three:** Swiss rounds may be Bo1 or Bo3 at the organiser's discretion, Bo3 strongly recommended at Regionals and above, **all top cut must be Bo3**; matches run their course of up to three games (§4.2).
- Species and item clauses (no duplicate Pokédex species or held items) are part of standard team construction. [S] https://pokedexgenerator.com/guides/how-vgc-works (third-party summary)
- Relevance: VGC is a **bring-more-than-you-play, full-information-about-the-opponent, best-of-N** structure. Its three levers (list reveal, selection, series) are separable.

---

## 5. Pocket's own solo content, TCG Live, and the Game Boy games

### Pokémon TCG Pocket
- **Solo Battles** come in four tiers (Beginner, Intermediate, Advanced, Expert) per expansion; each tier is a fixed, pre-built AI deck, usually built around a set's cards or a type. Beating a deck unlocks the next, harder one. Standard solo does not spend stamina. [S] https://the-pokemon-trading-card-game-pocket.fandom.com/wiki/Solo_Battle ; https://www.serebii.net/tcgpocket/solobattles.shtml (page confirms tiers per set only) [F]
- First-clear rewards scale with tier (Beginner: 25 EXP, 2 Pack Hourglasses, 50 Shinedust; Expert: 100 EXP, 7 Pack Hourglasses, 200 Shinedust; 1 Shop Ticket each). Each fight has optional **tasks** (e.g. win with an all-Fire deck, win by a certain turn, win without losing a Pokémon) that pay extra tickets. [S] https://the-pokemon-trading-card-game-pocket.fandom.com/wiki/Solo_Battle (via search) ; [F] https://www.siliconera.com/best-decks-for-pokemon-tcg-pocket-gible-solo-battle-event/ for the task examples.
- **Drop Events** are limited-time solo battles against brand-new decks, usually themed on the event's featured Pokémon, with their own stamina. [F] https://www.pokemon-france.com/en/guides/pokemon-tcg-pocket/events/
- Event battles pay chance rewards: Beginner about 50% chance of a promo card, Expert guaranteed. Losing an event battle spends no stamina, so retry is free. [F] https://www.siliconera.com/best-decks-for-pokemon-tcg-pocket-gible-solo-battle-event/
- Higher missions often restrict the cards you may use (e.g. only diamond-rarity or lower). [S] https://www.sportskeeda.com/pokemon/best-decks-blastoise-drop-event-pokemon-tcg-pocket
- **Emblem Events are PvP, not PvE:** wins on the ladder earn a display-only emblem tier (participation/bronze/silver/gold). Not a model for a gauntlet. [F] https://www.pokemon-france.com/en/guides/pokemon-tcg-pocket/events/
- **Limited Battle Events** (announced Oct 2026): rules restrict eligible cards; win counts earn accessories and promo packs. [F] https://www.pokemon.com/us/news/read-the-pokemon-tcg-pocket-october-2026-producer-letter
- **Rental decks:** as of the October 2026 letter, rental decks open on pack release, with unlimited uses and usable in versus. The letter also says the number of rental decks makes choosing hard. [F] same letter. Earlier system: 10 uses each, unlock the highlight card first, no versus. [S] https://screenrant.com/pokemon-tcg-how-to-get-rental-decks/ ; https://gamerant.com/pokemon-rental-decks-tcg-pocket-explained-get-how-use-expired/
- Solo has an optional **auto-battle** where the AI plays for you. [F] https://en.wikipedia.org/wiki/Pok%C3%A9mon_Trading_Card_Game_Pocket
- Player sentiment on solo: an app-store review calls solo "very easy" and says the coin flip seems to favour the AI. [S] (one review, via search) https://www.sportskeeda.com/pokemon/best-decks-blastoise-drop-event-pokemon-tcg-pocket
- **Not found:** any documentation of how the Solo AI decides. Do not assume.

### Pokémon TCG Live / TCG Online
- TCG Live has **no single-player campaign**. Its only AI play is "Test Deck": your deck vs a current or former starter deck, no timers. The older TCG Online had a "Trainer Challenge" solo mode against pre-constructed theme decks. [S] https://pokemondungeon.com/pokemon-tcg-live/ ; https://en.wikipedia.org/wiki/Pok%C3%A9mon_TCG_Online
- "Trainer Trials" is a rotating casual PvP mode with deck-building constraints (e.g. Gym Leader Challenge: one type per deck, no Rule Box cards, singleton). [S] https://www.pockettactics.com/pokemon-trading-card-game-live/trainer-trials ; https://community.pokemon.com/en-us/discussion/18189/gym-leader-challenge-is-coming-to-pokemon-trading-card-game-live
- Takeaway: official TCG video games offer almost no PvE structure beyond Pocket's tiered solo battles.

### Game Boy "Pokémon Trading Card Game" (JP 1998, NA 2000), in depth
**Structure**
- Digital TCG with light RPG elements; 60-card decks. You pick **one of three starter decks** (Bulbasaur, Charmander, Squirtle) at Dr. Mason's lab, plus 30 extra cards. [F] https://en.wikipedia.org/wiki/Pok%C3%A9mon_Trading_Card_Game_(video_game) ; [F] http://www.pokemondungeon.com/pokemon-trading-card-game-gbc
- TCG Island has **8 clubs, one per card type** (Grass Nikki, Science Rick, Fire Ken, Water Amy, Lightning Isaac, Psychic Murray, Rock Gene, Fighting Mitch). You duel the club's members, then its Club Master; each Master gives a Master Medal and two booster packs. [F] http://www.pokemondungeon.com/pokemon-trading-card-game-gbc
- 8 medals open the Pokémon Dome with **4 Grand Masters** (Courtney Moltres, Steve Zapdos, Jack Articuno, Rod Dragonite), then the rival Ronald in a final duel for the four Legendary cards. [F] same page.
- **Fixed opponent decks:** every Club Master and Grand Master has a fixed deck; Ronald uses several named decks across five duels. Club Master matches use 6 prize cards; benches hold 5. [F] same page.
- Gating by collection: Fire Club Master Ken requires 300 cards before you can duel. [F] same page.

**Rewards and growth**
- Packs come from four series (Colosseum, Evolution, Mystery, Laboratory); most wins grant **two packs**; a fifth promo set is never sold. 226 cards. [F] http://www.pokemondungeon.com/pokemon-trading-card-game-gbc ; https://en.wikipedia.org/wiki/Pok%C3%A9mon_Trading_Card_Game_(video_game)
- You store up to 4 decks; an Auto Deck Machine builds a pre-made deck only if you own every card on its list; a Deck Save Machine stores custom decks. [F] same page; Wikipedia.
- Growth loop is **collect from fixed fights, then re-tune your own deck**: there is no per-fight replacement rule, the player rebuilds freely.

**Loss**
- The page documents no general penalty for losing a normal duel; you simply duel again. Exceptions: Ronald's first and third duels allow one attempt at the prize; the Challenge Machine has no pause or save. [F] http://www.pokemondungeon.com/pokemon-trading-card-game-gbc

**Roguelite-like modes bolted onto the campaign**
- **Challenge Cups** (Challenge Hall): three-round knockouts, first unlocked after the third Medal and the second after the fifth; after the Grand Masters fall a Cup can start with 25% chance on save load. [F] same page.
- **Challenge Machine:** after the Grand Masters, five random opponents back to back with one deck. [F] same page. This is, in miniature, exactly the proposed mode: a streak of 5 with one deck.
- **Card Pop!**: IR-linked cartridges each get a random card; 1/256 chance of a phantom card. [F] same page.

### Pokémon Card GB2 (JP-only, 2001)
- Adds Team GR plot; 7 GR Forts on GR Island, each with a Fort Leader behind several members, plus a 4-part GR Coin to enter; after the Forts you return to the Grand Masters and then fight King Biruritchi. [S] https://bulbapedia.bulbagarden.net/wiki/Fort_Leader ; https://bulbapedia.bulbagarden.net/wiki/Pok%C3%A9mon_Card_GB
- **Leaders duel under special rules**: e.g. Lightning Fort leader's Lightning Pokémon do +10 damage; Water Fort leader's Water Pokémon have retreat cost -1. Leaders give Event Coins and two packs. [S] same pages (via search summary).
- Reward per duel: typically one pack versus two in GB1. [S] https://gamefaqs.gamespot.com/gbc/581059-pokemon-card-gb2/reviews/147376
- Grand Masters Cup is an 8-duelist bracket then a finals vs a random Grand Master; the champion picks 2 of 4 random promo rewards. [S] https://bulbapedia.bulbagarden.net/w/index.php?title=Pok%C3%A9mon_Dome
- 16 Battle Masters total in the sequel; 445 cards; training mode and deck rating. [F] https://en.wikipedia.org/wiki/Pok%C3%A9mon_Trading_Card_Game_(video_game)

---

## What transfers to a 20-card Pocket gauntlet

Ranked by (fit with "fixed list, fixed script, partial picks, no meta") x (size of the payoff). Rule-interpretation items are owner decisions per CLAUDE.md.

1. **Win-swap: replace a card of yours with a card from the opponent you just beat.** Factory's central loop; also Emerald Rogue's mini-boss reward. Perfect "partial pick"; each fixed boss list becomes a known pick pool, so the run is learnable. https://www.serebii.net/emerald/factory.shtml ; https://www.pokeporto.com/pokemon-emerald-rogue-changelog/
2. **Show the opponent's list (or a tell) before the fight.** VGC open team list + Factory style hint + Rogue's statue. With fixed decks this is free, makes deck tuning the skill, and the Rogue dial (free on Easy, costly on Average, absent on Hard) gives you difficulty for nothing. https://mcdn.pokemon.com/pokemon-prod/raw/upload/v1/live/static-assets/content-assets/cms2/pdf/play-pokemon/rules/play-pokemon-vgc-tournament-handbook-en.pdf ; https://altissimo1.github.io/Main-Series/RSE/battle-factory.html ; https://www.pokeporto.com/pokemon-emerald-rogue-changelog/
3. **Short fixed ladder with a boss at the end of each set of 7 or fewer.** Frontier sets of 7, Tents of 3, GB Challenge Machine of 5. One Pocket game is short, so 5-8 fights per run keeps a run to one sitting. https://www.serebii.net/emerald/factory.shtml ; https://pokemon.fandom.com/wiki/Battle_Tent ; http://www.pokemondungeon.com/pokemon-trading-card-game-gbc
4. **Type-themed opponents with a readable identity.** GB1: 8 clubs, one per type; Pocket Step-Up decks are type/set themed; Rogue gyms are type-themed. Gives the player a plan against each boss and lets energy-zone choice matter. http://www.pokemondungeon.com/pokemon-trading-card-game-gbc ; https://www.serebii.net/tcgpocket/solobattles.shtml
5. **Fixed boss lists that replace a normal slot (Brain pattern).** Same boss team every time (Palmer, Chatelaines, Radical Red gyms) so strategies and guides emerge; it also fits "FIXED decklist". https://altissimo1.github.io/Main-Series/BDSP/battle-tower.html ; https://github.com/mbro2010/RadicalRed
6. **Second chance = free retry of the same fight from its start, capped.** PokéRogue's retry reloads the wave; Pocket event battles spend no stamina on a loss; GB1 just lets you duel again. Cheapest, easiest to build with a deterministic seed, and no Bo3 needed. https://raw.githubusercontent.com/pagefaultgames/pokerogue/beta/src/phases/game-over-phase.ts ; https://www.siliconera.com/best-decks-for-pokemon-tcg-pocket-gible-solo-battle-event/ ; http://www.pokemondungeon.com/pokemon-trading-card-game-gbc
7. **Boss "special rules" instead of new cards.** GB2 Fort Leaders (+10 Lightning damage, retreat -1 for Water), Pocket Limited Battle Events, Hardcore bans. Gives bosses identity cheaply. Requires owner sign-off (rule changes). https://bulbapedia.bulbagarden.net/wiki/Fort_Leader ; https://www.pokemon.com/us/news/read-the-pokemon-tcg-pocket-october-2026-producer-letter
8. **Choose 1 of 3 starter decks.** GB1 (Bulbasaur/Charmander/Squirtle) and Pocket rentals (6 Dual Fusion rentals at launch) both use pre-built decks, so the run needs no collection. Pairs with the Energy Zone type choice. https://en.wikipedia.org/wiki/Pok%C3%A9mon_Trading_Card_Game_(video_game) ; https://www.pokemon.com/us/news/read-the-pokemon-tcg-pocket-october-2026-producer-letter
9. **Rewards offered as a short menu (3 options), with a reroll that gets costlier.** PokéRogue: 3 options, reroll = ceil(wave/10) x 250 x 2^n. Needs a currency; use only if run money is wanted. https://raw.githubusercontent.com/pagefaultgames/pokerogue/beta/src/phases/select-modifier-phase.ts
10. **Escalation by set, not by streak length.** Factory IVs and powerful rentals rise by battle/swap count; Tower power rises every 7. In cards: later opponents get tighter, higher-rarity lists. https://altissimo1.github.io/Main-Series/RSE/battle-factory.html
11. **Optional per-fight tasks that pay a bonus pick.** Pocket tasks (win by turn X, win without losing a Pokémon, win with one type). Adds replay value without meta-progression. https://www.siliconera.com/best-decks-for-pokemon-tcg-pocket-gible-solo-battle-event/
12. **Difficulty as a dial the player picks at run start.** Pocket's four tiers; Radical Red Normal/Hardcore; Rogue Easy/Average/Hard. Same content, different opponent lists/hints/rewards. https://www.serebii.net/tcgpocket/solobattles.shtml ; https://github.com/mbro2010/RadicalRed
13. **Optional challenge clauses (Nuzlocke culture).** Offer opt-in rule sets (e.g. no retries, single type) with a badge, not baked-in difficulty. https://www.nuzlocke.com/about/
14. **Best-of-three as an alternative second chance, with "bring more, play fewer".** VGC: Bo3 required for top cut, bring 4-6 and pick 4. For a 20-card deck this only works with a small side pool (e.g. 2-3 swap cards) between games; costs 3x play time per fight. Keep as option B to #6. https://mcdn.pokemon.com/pokemon-prod/raw/upload/v1/live/static-assets/content-assets/cms2/pdf/play-pokemon/rules/play-pokemon-vgc-tournament-handbook-en.pdf
15. **Bonus opponent rule from Factory: no species/item overlap with the player's team.** Stops the first boss from mirroring your picks. Minor, only if opponent lists are assembled rather than fully fixed. https://altissimo1.github.io/Main-Series/RSE/battle-factory.html

## What would NOT transfer, and why

- **Randomly generated opponent teams (Factory, Tower, Noland).** The brief wants fixed lists; take the swap and reveal ideas, not the generation.
- **Levels, EVs/IVs, level caps, grinding limits.** No levelling exists in cards; Run & Bun/Radical Red caps exist to stop over-levelling. The closest analogue is capping deck power by opponent tier (#10), not a literal cap.
- **Permadeath of individual Pokémon (Nuzlocke, Rogue).** Losing a card from a 20-card, 2-copy deck is far more punishing than losing 1 of 6 Pokémon; as an opt-in clause only (#13).
- **Wild catching / encounters as roster growth.** There are no encounters; the draft replaces this.
- **Meta-progression (candy, eggs, gacha, hub quests, permanent unlocks).** Rogue and PokéRogue lean on it, and PokéRogue's grind and gacha are among its main criticisms; the owner said no meta-progression. https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/PokeRogue
- **200-wave and 21/49-battle streaks.** Built for hours-long sessions; too long for a card game with variance.
- **Doubles, speed order, team preview as a mind-game, 90-second timers.** Do not apply to a scripted opponent; timers are meaningless vs a bot.
- **Full healing and bag-ban rules.** Cards have no persistent damage or bag.
- **Pocket Emblem Events.** They are PvP ladder prestige, not PvE.
- **Pocket's Solo AI behaviour.** Not documented anywhere I could find, so it cannot be copied or relied on as a reference for "scripted behaviour".
- **GB1 "collect everything" reward loop (packs).** Rebuilding freely from a big collection conflicts with the 20-card "partial pick" design; take only the fixed-fight structure.

## Gaps and low-confidence items

- Bulbapedia and the official PokéRogue wiki could not be fetched, so many specifics are [S]. Re-verify any number before it lands in a spec.
- Battle Tower per-set scaling (exact trainer groups by battle number) was not obtained; only "power rises every set of 7" and the NPC eligibility chart exist in [S] sources.
- Emerald Rogue's route cadence ("gym every 8th stop") is from a third-party guide, not the developer.
- GB TCG loss handling: I found no source stating a loss penalty either way beyond the listed exceptions; "no penalty" is inferred from silence on the page.
- GB2 details are from search summaries of Bulbapedia/GameFAQs, not pages I could open.
