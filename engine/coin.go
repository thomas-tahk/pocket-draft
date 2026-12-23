package engine

// flipCoin flips one coin for player p from the seeded rng — never a second
// RNG source, so folding the same log reproduces every flip (ADR-0005) — and
// records it on the move being applied (spec F11). first marks the first flip
// of an effect: it waits for p's tap unless p is the bot. Inside an attack's
// effect use EffectContext.Flip, which tracks first for you.
func (g *Game) flipCoin(p int, first bool) bool {
	return g.recordFlip(p, g.drawFlip(FlipCheck{}), first)
}

// drawFlip draws a flip from the seeded rng. f says what is known of it, for CheckFlips.
func (g *Game) drawFlip(f FlipCheck) bool {
	heads := g.rng.intn(2) == 0
	if g.probe != nil {
		return g.probe.see(heads, f)
	}
	return heads
}

// checkupFlip flips for a condition on player i's Active at the Checkup, unless
// that Pokémon is already out of HP and nothing can save it: then no coin is
// flipped (owner 2026-12-22). The draw is still made, so a game saved before
// this rule plays back the same.
func (g *Game) checkupFlip(i int) (heads, flipped bool) {
	left := g.hpLeft(i, 0)
	skip := left+g.checkupHealing(i) <= 0
	heads = g.drawFlip(FlipCheck{Skipped: skip, Healed: left <= 0 && !skip})
	if skip && g.probe == nil {
		return false, false
	}
	return g.recordFlip(i, heads, true), true
}

// checkupHealing is the most HP this Checkup's Abilities can still give back to
// player p's Active.
func (g *Game) checkupHealing(p int) int {
	total := 0
	for _, pos := range targets() {
		a := g.dueAtCheckup(p, pos)
		if a == nil {
			continue
		}
		for _, op := range a.AtCheckup {
			if h, ok := op.(HealEach); ok {
				total += h.Amount
			}
		}
	}
	return total
}

// recordFlip records a flip of p's that landed heads or not.
func (g *Game) recordFlip(p int, heads, first bool) bool {
	g.flips = append(g.flips, CoinFlip{Flipper: p, Heads: heads, Waits: first && !g.S.Mode.isBot(p)})
	return heads
}

// isBot reports whether player p is the bot: P2 in a game against the bot.
func (m Mode) isBot(p int) bool { return m == VsBot && p == 1 }
