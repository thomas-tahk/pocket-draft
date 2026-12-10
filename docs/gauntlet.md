# Gauntlet — the PvE roguelite mode

_Design v1.1, 2026-12-10 (v1 + plan-review fixes: 6 fights, path choice, consolation pick, no lonely 1-1 lines)._ _ Written by the chief from the owner's 2026-11-28 and
2026-12-10 direction plus research in `docs/chief/research/pve-card-roguelites.md`
and `docs/chief/research/pve-pokemon-roguelikes.md`. Every line marked **(guess)**
is a call the owner hasn't made; each is built so it is cheap to change, and
listed in `docs/questions/M5.md`._

## The owner's fixed points

- Single player. You fight a series of opponents with your deck.
- Each opponent has a **fixed decklist** and **fixed behaviour**.
- You **start with a basic deck**; **partial picks along the way replace** its cards.
- **Some second chance** after a loss — coin flips decide too many games for one-and-out.
- **No meta-progression.** Every run starts equal.
- Inspired by VGC and Pokémon fan roguelites. Draft mode stays, untouched.

## One run

```
Pick a starter (1 of 3)
  → Fight 1 → reward → Fight 2 → reward → LEADER → big reward
  → Fight 4 → reward → Fight 5 → reward → CHAMPION
(at every stop: choose 1 of 2 opponents, having seen both lists)
```

| Piece | v1 rule | Source |
|---|---|---|
| Length | 6 fights: 2 trainers, a Leader, 2 trainers, the Champion **(guess)** — 8 fights plus retries was over an hour on a phone | Shorter than Dungeon Run's 8; one phone sitting |
| Opponents | Drawn per run from tier pools: tier 1 pool → fights 1–2, Leader pool → 3, tier 2 pool → 4–5, Champion pool → 6. A beaten opponent never returns; one you passed over may. Fights 1–2 never offer a type your starter is weak to | Battle Frontier sets; distinct opponents per stage |
| Path choice | At every stop **two opponents** are shown with full lists; you pick which to fight | Scouting needs a decision attached (StS map, Emerald Rogue routes) |
| Opponent identity | Each has a name, a type theme, a fixed 20-card list and Energy Zone | GB TCG clubs, one type each |
| Scouting | Before every fight you see the opponent's **whole list** | VGC open team sheets; Emerald Rogue's leader statue |
| Lives | **3 lives.** A loss costs one and you **replay the same opponent** — but first you take a **consolation pick** (a normal reward), so the retry isn't the same game. 0 lives ends the run **(guess: 3)** | Duels 3 lives, Arena 3 losses; PokéRogue retry |
| Leaving a battle | A Gauntlet battle never times out: it resumes whenever you come back. No silent life loss | — |
| Ties | A tie is a replay that costs nothing | — |
| Rewards | After a win: pick **1 of 3 offers**, then choose which cards leave to make room. The deck stays exactly 20 | Dungeon Run bundles; Duels fixed-16 swaps |
| Win-swap | One of the 3 offers is always taken **from the deck you just beat** — a Pokémon you can power (your Energy types or Colorless), else a Trainer | Battle Factory |
| Leader reward | After a Leader: the normal reward, then **add a second Energy type** to your Energy Zone, or keep one type | Opens off-type picks without wasting early ones |
| Scope | No currency, no shop, no rerolls, no relics in v1 **(guess)** | Ship the core loop first; relics need rule hooks |

### Starters

Three starters, one per type: **Grass, Fire, Water** **(guess)**. Each is a legal 20
of modest Basics and Stage 1s plus a few plain staples (Poké Ball, Professor's
Research, Potion) — playable, clearly upgradeable. No ex in a starter.

### Offers

An offer is **two copies of one card**, or a **2+2 line** (two Basics and two of
their evolution; four cards leave). Never a lonely 1-1 line: Pocket decks run
2-ofs for consistency **(guess)**.

- Offer cards lean to your Energy Zone types (plus Colorless), reusing the draft's
  type weights; strength rises with the stage of the run (tier by fight number).
- Never an offer that would put a 3rd copy in your deck.
- An evolution alone is offered only if you already hold two of its lower stage.
- A second Energy type only shapes offers once you have taken it.
- **Swap screen:** your 20 cards; tap the ones that leave; confirm when the count
  matches. You can also **skip** the reward and keep your deck.

### Opponents

- A fixed list, built only from cards whose text the engine already plays.
- Difficulty: tier 1 decks are honest but clunky (few Trainers, mismatched
  lines); tier 2 are focused; Leaders and the Champion run ex and real engines.
- Behaviour: the existing deterministic practice bot. Per-opponent styles and
  boss rule twists ("the Leader's Active starts with a Tool") are **M6**.
- Balance target, measured by a headless bot-vs-bot sim: the starter beats tier 1
  ~55–65%; a hand-authored "upgraded starter" (what sensible rewards look like by
  fight 6) beats the Champion ~35–50%. Bot-vs-bot is not human-vs-bot: the owner's
  play-test at milestone end is the real check.

## What is reused

Battle board, bot, replay, run record and resume, card zoom, deck share. A
gauntlet battle is a normal battle with the bot's deck pinned (`bot` on
`POST /api/new`).

## Screens

1. **Home** — two modes: **Gauntlet** (new) and **Draft** (today's draft run).
2. **Choose your starter** — three decks side by side, full lists on tap.
3. **Route** — the 6 stops in a line; your lives; the next opponent's card with
   both choices' lists; **Battle** the one you pick.
4. **Reward** — 3 offers; pick one → swap screen.
5. **Run over** — won or lost, the route with results, replay any fight, copy the
   final deck.

## Later (not v1)

Boss rule twists · opponent play styles · rerolls · optional elite fights for a
bigger reward · relics outside the 20 slots · a difficulty dial at run start ·
async PvP against other players' finished gauntlet decks.
