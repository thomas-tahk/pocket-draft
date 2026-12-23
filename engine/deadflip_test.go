package engine

import "testing"

// deadAtCheckup is a Pokémon that Poison or Burn finishes off at the Checkup.
func deadAtCheckup(hp int, conditions ...Status) (*Game, *InPlay) {
	g, me := conditionGame()
	me.Card.HP = hp
	for _, s := range conditions {
		me.Inflict(s)
	}
	return g, me
}

func lastFlips(g *Game) []CoinFlip { return g.Actions[len(g.Actions)-1].Flips }

// Owner 2026-12-22: no coin is flipped for a Pokémon that is already out of HP.
func TestNoCheckupFlipForAKnockedOutPokemon(t *testing.T) {
	cases := map[string]struct {
		hp         int
		conditions []Status
	}{
		"poison, then burn": {10, []Status{Poison, Burn}},
		"burn itself":       {20, []Status{Burn}},
		"poison, asleep":    {10, []Status{Poison, Asleep}},
		"burn, asleep":      {20, []Status{Burn, Asleep}},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			g, me := deadAtCheckup(c.hp, c.conditions...)
			endTurn(t, g)
			if flips := lastFlips(g); len(flips) != 0 {
				t.Errorf("flips %+v, want none", flips)
			}
			if g.S.Players[0].Active == me {
				t.Error("the Pokémon is still Active, want it Knocked Out")
			}
		})
	}
}

// A Pokémon with any HP left still flips.
func TestCheckupFlipWithHPLeft(t *testing.T) {
	g, _ := deadAtCheckup(30, Burn, Asleep)
	endTurn(t, g)
	if flips := lastFlips(g); len(flips) != 2 {
		t.Errorf("flips %+v, want Burn's and Sleep's", flips)
	}
}

// A Checkup heal can still bring it back above 0 HP, so its flip counts.
func TestCheckupFlipKeptWhenAHealCanSaveIt(t *testing.T) {
	g, me := deadAtCheckup(20, Burn)
	g.S.Players[0].Bench[BenchBehind].Card.Ability = &Ability{
		Name: "Salt", CheckupOf: EveryCheckup, AtCheckup: []EffectOp{HealEach{Amount: 10}}}
	endTurn(t, g)
	if flips := lastFlips(g); len(flips) != 1 {
		t.Errorf("flips %+v, want Burn's", flips)
	}
	if g.S.Players[0].Active != me {
		t.Error("the healed Pokémon left play")
	}
}

// A skipped flip still uses its draw, so a saved game plays on the same.
func TestSkippedFlipStillDraws(t *testing.T) {
	g, _ := deadAtCheckup(20, Burn, Asleep)
	g.rng = newRng(9)
	want := newRng(9)
	want.intn(2)
	want.intn(2)
	g.resolveStatus()
	if got, w := g.rng.intn(1<<30), want.intn(1<<30); got != w {
		t.Errorf("next draw %d, want %d", got, w)
	}
}
