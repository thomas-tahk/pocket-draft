# Gauntlet balance (#146)

Bot-vs-bot sim, N=200 per cell, seeds 1..200 fixed (deterministic, noise about ±3.5). Stuck games: 0 in every cell. Cells are the win % of the column deck.

Reproduce: `cd server && PD_SIM=1 PD_SIM_A=<deck> PD_SIM_B=all PD_SIM_N=200 go test -run TestGauntletSim -v`. Upgraded fixtures: add `PD_SIM_EXTRA=testdata/gauntlet-upgraded.json`.

## Targets (raw starter win %, per cell)

| tier | band |
|---|---|
| t1 | 55-65 |
| leaders | 30-45 |
| t2 | 25-45, no cell below 15 |
| champions | raw starter 5-25; upgraded fixtures 35-50 |

A cell missing its band because of a type weakness may stay out, with a reason.

## Table

| opponent | grass | fire | water | grass-up | fire-up | water-up |
|---|---|---|---|---|---|---|
| t1-scalehand | 60.0 | 59.5 | 64.0 | | | |
| t1-daytripper | 55.5 | 65.0 | 64.0 | | | |
| t1-quarry | 69.5 | 55.0 | 58.5 | | | |
| t1-fortune | 60.0 | 67.5 | 60.5 | | | |
| t1-prankster | 60.0 | 64.5 | 59.0 | | | |
| leader-quarry | 43.5 | 40.5 | 42.0 | | | |
| leader-breeder | 39.0 | 38.0 | 38.5 | | | |
| t2-forge | 3.5 | 28.0 | 69.0 | | | |
| t2-reef | 33.0 | 22.0 | 41.5 | | | |
| t2-storm | 28.0 | 44.5 | 12.5 | | | |
| t2-foundry | 39.0 | 85.5 | 46.0 | | | |
| t2-greenhouse | 31.5 | 75.5 | 38.5 | | | |
| champion-tide | 8.0 | 11.5 | 19.0 | 41.5 | 35.5 | 48.5 |
| champion-nightfall | 16.0 | 15.5 | 11.0 | 41.5 | 42.0 | 41.5 |

## Out-of-band cells

| cell | why |
|---|---|
| forge vs grass 3.5 | Grass is weak to Fire (+20 every hit); also below the 15 floor |
| forge vs water 69.0 | Water hits Fire for +20 |
| reef vs fire 22.0 | Fire is weak to Water |
| storm vs water 12.5 | Water is weak to Lightning; below the 15 floor |
| foundry vs fire 85.5 | Metal is weak to Fire |
| greenhouse vs fire 75.5 | Grass is weak to Fire |
| quarry vs grass 69.5, fortune vs fire 67.5 | 2.5-4.5 pts over the t1 band: #158 cut cards to fit a win-swap pair (fortune lost Kirlia, so its Ralts can't evolve). Seeds are fixed, so this is the deck change, not noise. Kept: t1 is meant to be clunky; owner's play-test decides |
| foundry vs water 46.0 | 1 pt over after #158 swapped Klink/Mawile for Jigglypuff |

Every other cell is in band. Upgraded vs non-champions (no target): t1 62-94, leaders 52-74, t2 13-98.

## Notes

- t1 avoids Fire, Water, Lightning so no starter takes a weakness hit in fights 1-2. The Dragon deck uses Water+Lightning energy (engine has no Dragon/Colorless energy).
- t2 decks were retuned down with fewer top-end cards and a filler Basic each (no ex in t2). Greenhouse mirror vs grass went 5.5 to 31.5 by cutting Rillaboom and Bellossom to one copy each.
- Champions were tuned to the upgraded fixtures, hence raw starters at 8-19.
- The upgraded fixtures (`server/testdata/gauntlet-upgraded.json`) are a guess at five sensible rewards. Fire-up (Typhlosion line) is much stronger than grass-up outside champions.
- Bot-vs-bot is not human-vs-bot. The owner play-test is the real check.
