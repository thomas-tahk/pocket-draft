# Gauntlet — the PvE roguelite mode

_Design v1, 2026-12-10. Written by the chief from the owner's 2026-11-28 and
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
  → Fight 1 → reward → Fight 2 → reward → Fight 3 → reward → LEADER 1 → big reward
  → Fight 5 → reward → Fight 6 → reward → Fight 7 → reward → CHAMPION
```

| Piece | v1 rule | Source |
|---|---|---|
| Length | 8 fights: 3 trainers, a Leader, 3 trainers, the Champion **(guess)** | Dungeon Run / Balatro / Monster Hunt all use 8; Frontier sets of 7 |
| Opponents | Drawn per run from tier pools, never repeated in a run: tier 1 pool → fights 1–3, Leader pool → 4, tier 2 pool → 5–7, Champion pool → 8 | Battle Frontier sets; distinct opponents per stage (Dalaran Heist's repeats were disliked) |
| Opponent identity | Each has a name, a type theme, a fixed 20-card list and Energy Zone | GB TCG clubs, one type each |
| Scouting | Before every fight you see the opponent's **whole list** | VGC open team sheets; Emerald Rogue's leader statue |
| Lives | **3 lives.** A loss costs one and you **replay the same opponent**. 0 lives ends the run **(guess: 3)** | Duels 3 lives, Arena 3 losses; PokéRogue retry |
| Ties | A tie is a replay that costs nothing | — |
| Rewards | After a win: pick **1 of 3 offers**, then choose which cards leave to make room. The deck stays exactly 20 | Dungeon Run bundles; Duels fixed-16 swaps |
| Win-swap | One of the 3 offers is always taken **from the deck you just beat** | Battle Factory |
| Leader reward | After a Leader: the normal reward, then **add a second Energy type** to your Energy Zone, or keep one type | Opens off-type picks without wasting early ones |
| Scope | No currency, no shop, no rerolls, no relics in v1 **(guess)** | Ship the core loop first; relics need rule hooks |

### Starters

Three starters, one per type: **Grass, Fire, Water** **(guess)**. Each is a legal 20
of modest Basics and Stage 1s plus a few plain staples (Poké Ball, Professor's
Research, Potion) — playable, clearly upgradeable. No ex in a starter.

### Offers

An offer is **a pair**: two copies of one card, or a Basic plus its evolution, or
two Trainers that go together. Pairs, because Pocket decks run 2-ofs for
consistency **(guess)**.

- Offer cards lean to your Energy Zone types (plus Colorless), reusing the draft's
  type weights; strength rises with the stage of the run (tier by fight number).
- Never an offer that would put a 3rd copy in your deck.
- An evolution in an offer comes with its missing lower stage if you don't have it.
- **Swap screen:** your 20 cards; tap the ones that leave; confirm when the count
  matches. You can also **skip** the reward and keep your deck.

### Opponents

- A fixed list, built only from cards whose text the engine already plays.
- Difficulty: tier 1 decks are honest but clunky (few Trainers, mismatched
  lines); tier 2 are focused; Leaders and the Champion run ex and real engines.
- Behaviour: the existing deterministic practice bot. Per-opponent styles and
  boss rule twists ("the Leader's Active starts with a Tool") are **M6**.
- Balance target, measured by a headless bot-vs-bot sim: the starter beats tier 1
  ~55–65%; a starter that took sensible rewards beats the Champion ~35–50%.

## What is reused

Battle board, bot, replay, run record and resume, card zoom, deck share. A
gauntlet battle is a normal battle with the bot's deck pinned (`bot` on
`POST /api/new`).

## Screens

1. **Home** — two modes: **Gauntlet** (new) and **Draft** (today's draft run).
2. **Choose your starter** — three decks side by side, full lists on tap.
3. **Route** — the 8 stops in a line; your lives; the next opponent's card with
   their list; **Battle**.
4. **Reward** — 3 offers; pick one → swap screen.
5. **Run over** — won or lost, the route with results, replay any fight, copy the
   final deck.

## Later (not v1)

Boss rule twists · opponent play styles · rerolls · optional elite fights for a
bigger reward · relics outside the 20 slots · a difficulty dial at run start ·
async PvP against other players' finished gauntlet decks.
