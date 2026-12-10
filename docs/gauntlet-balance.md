# Gauntlet balance (#146)

Bot-vs-bot sim, N=200 per cell, seeds 1..200 fixed (deterministic, noise about ±3.5). Stuck games: 0 in every cell. Win % is the row's opponent facing the column deck.

Reproduce: `cd server && PD_SIM=1 PD_SIM_A=<deck> PD_SIM_B=all PD_SIM_N=200 go test -run TestGauntletSim -v`. Upgraded fixtures: add `PD_SIM_EXTRA=testdata/gauntlet-upgraded.json`.

## Starters (win % of the starter) and upgraded starters

| opponent | tier | grass | fire | water | grass-up | fire-up | water-up |
|---|---|---|---|---|---|---|---|
| t1-scalehand | t1 | 60.0 | 59.5 | 64.0 | | | |
| t1-daytripper | t1 | 55.5 | 65.0 | 64.0 | | | |
| t1-quarry | t1 | 65.0 | 55.0 | 60.5 | | | |
| t1-fortune | t1 | 57.0 | 54.5 | 55.5 | | | |
| t1-prankster | t1 | 65.0 | 61.0 | 56.5 | | | |
| leader-quarry | leader | 43.5 | 40.5 | 42.0 | | | |
| leader-breeder | leader | 39.0 | 38.0 | 38.5 | | | |
| t2-forge | t2 | 2.5 | 21.5 | 64.0 | | | |
| t2-reef | t2 | 23.5 | 18.5 | 37.5 | | | |
| t2-storm | t2 | 18.5 | 23.5 | 12.0 | | | |
| t2-foundry | t2 | 18.0 | 80.5 | 25.5 | | | |
| t2-greenhouse | t2 | 5.5 | 50.0 | 22.5 | | | |
| champion-tide | champion | 8.0 | 11.5 | 19.0 | 41.5 | 35.5 | 48.5 |
| champion-nightfall | champion | 16.0 | 15.5 | 11.0 | 41.5 | 42.0 | 41.5 |

Upgraded vs non-champions (reference, no target): t1 62-94, leaders 52-74, t2 11-95.

## Targets

| target | result |
|---|---|
| starter vs t1: 55-65 | met, with 4 cells on the edge: fire vs fortune 54.5, fire vs quarry 55.0 (inside noise), grass vs quarry 65.0, grass vs prankster 65.0 |
| starter vs leaders: 30-45 | met (38.0-43.5) |
| upgraded vs champions: 35-50 | met (35.5-48.5) |
| t2 | no target given; see below |

## Notes

- t1 avoids Fire, Water, Lightning so no starter takes a weakness hit in fights 1-2. t1 Dragon deck uses Water+Lightning energy (engine has no Dragon/Colorless energy).
- Weakness gifts live at t2 and above: Forge (Fire) beats Grass, Reef/Tide (Water) beat Fire, Storm (Lightning) beats Water. Grass vs Forge at 2.5% is the weakness bite; a base starter should not expect to win it. Foundry (Metal) is weak to Fire: fire starter wins 80.5%.
- Base starters vs champions are 8-19% by design: champions were tuned against the upgraded fixtures, not the base decks.
- Hand-authored upgraded fixtures (`server/testdata/gauntlet-upgraded.json`) are a guess at five sensible rewards. Fire-up (Typhlosion line) is much stronger than grass-up against everything but champions; if real reward picks skew that way, champions need a bump.
- Bot-vs-bot is not human-vs-bot. The owner play-test is the real check.
