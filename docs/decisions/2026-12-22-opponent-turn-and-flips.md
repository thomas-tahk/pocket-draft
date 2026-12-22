# Opponent's turn and pointless flips (2026-12-22)

- **Opponent's turn:** must be followable on the board alone. "you can only tell some pieces shifted but only way you can reasonably keep track is through history and that should not be the case." Fewer animations, but "without having cards go by so quickly you can't understand what happened", and they must not eat into a per-turn timer.
- **Coin flips:** no flip for a Pokémon already dead from Poison or Burn. He can't list every edge case, so a test plays each flip both ways and fails if a skipped one could have changed the game (`TestOnlyPointlessFlipsAreSkipped`).
- **Open:** a Checkup heal (Garganacl's Blessed Salt) can currently save a Pokémon whose Poison or Burn damage reached its HP, so its flip is still shown. Not confirmed against the real game.
- **Goal:** take Pocket's combat mechanics into other scenarios and modes. Every functional card variation matters, art variations don't. Whether it's fun is his call.
