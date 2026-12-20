package main

import (
	"testing"

	"github.com/thomas-tahk/pocket-draft/engine"
)

// C4/C5: the view says which of Asleep, Paralyzed, Confused a Pokémon has.
func TestInPlayViewShowsSpecialCondition(t *testing.T) {
	mon := &engine.InPlay{Card: engine.Card{Name: "X", HP: 60}, Energy: map[engine.Energy]int{}}
	mon.Inflict(engine.Paralyzed)

	v := toInPlayView(mon)

	if !v.Paralyzed || v.Asleep || v.Confused {
		t.Errorf("view asleep=%v paralyzed=%v confused=%v, want only paralyzed", v.Asleep, v.Paralyzed, v.Confused)
	}
}

// C7: paralyzed in its owner's own turn lasts until the end of the owner's next turn; once that turn starts, it ends this turn.
func TestParalysisEndsThisTurnOnlyOnceTheOwnersTurnStartedWithIt(t *testing.T) {
	useRealCards(t)
	g, p := trainerGame(t, realCard(t, "A2b-071"))
	mine := g.S.Players[p].Active
	mine.Inflict(engine.Paralyzed)
	if toInPlayView(mine).ParalyzedEndsThisTurn {
		t.Fatal("paralyzed during its owner's own turn: must not end this turn")
	}
	for _, who := range []int{p, 1 - p} { // my turn ends, the opponent's turn ends, mine starts again
		if err := g.Submit(engine.EndTurn{Player: who}); err != nil {
			t.Fatalf("end turn: %v", err)
		}
	}
	if !mine.Has(engine.Paralyzed) || !toInPlayView(mine).ParalyzedEndsThisTurn {
		t.Errorf("owner's next turn started paralyzed: want it to end this turn (conditions %v)", mine.Conditions())
	}
}
