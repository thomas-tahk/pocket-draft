package engine

import "testing"

// Two copies of one card in play carry different numbers, so the board can
// tell them apart; evolving one keeps its number.
func TestEachPokemonKeepsItsOwnNumber(t *testing.T) {
	// Arrange
	g := mainGame(3)
	pl := &g.S.Players[0]
	twin := legalBasic("B", "Twin", 1)
	pl.Hand = []Card{twin, twin, legalEvo("E", "Evo", "Twin")}

	// Act
	for slot := 0; slot < 2; slot++ {
		if err := g.Submit(PlayBasic{Player: 0, CardID: "B", Slot: slot}); err != nil {
			t.Fatalf("bench %d: %v", slot, err)
		}
	}
	first, second := pl.Bench[0].ID, pl.Bench[1].ID
	g.S.Turn += 2 // old enough to evolve
	if err := g.Submit(Evolve{Player: 0, HandCardID: "E", Target: 1}); err != nil {
		t.Fatalf("evolve: %v", err)
	}

	// Assert
	if first == 0 || second == 0 || first == second {
		t.Errorf("twins numbered %d and %d, want two different non-zero numbers", first, second)
	}
	if got := pl.Bench[0].ID; got != first {
		t.Errorf("number after evolving = %d, want %d", got, first)
	}
}
