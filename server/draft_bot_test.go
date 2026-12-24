package main

import (
	"fmt"
	"testing"
)

// Picks alone are one copy each: 20 different picks make exactly those 20.
func TestBotDeckIsThePicksWhenNothingRepeats(t *testing.T) {
	var picks []draftCard
	for i := 0; i < draftDeckSize; i++ {
		name := fmt.Sprintf("solo-%02d", i)
		picks = append(picks, draftCard{rawCard: rawCard{ID: name, Name: name, CardType: "Fire", Stage: "Basic"}})
	}

	ids := botDeckIDs(picks, map[string][]rawCard{})

	count := map[string]int{}
	for _, id := range ids {
		count[id]++
	}
	if len(ids) != draftDeckSize || len(count) != draftDeckSize {
		t.Fatalf("%d ids, %d distinct, want %d of each", len(ids), len(count), draftDeckSize)
	}
}

// syntheticDraftPool installs a small but varied rawByID so draftBotDeck can
// run a full 20-round draft without depending on the scraped public/data/cards.json.
func syntheticDraftPool(t *testing.T) {
	t.Helper()
	saved := rawByID
	t.Cleanup(func() { rawByID = saved })

	types := []string{"Fire", "Water", "Grass", "Lightning", "Psychic"}
	rarities := []struct {
		rarity, exKind string
	}{
		{"◊", "regular"}, {"◊◊", "regular"}, {"◊◊◊", "regular"}, {"◊◊◊◊", "ex"},
	}

	pool := map[string]rawCard{}
	for i := 0; i < 60; i++ {
		typ := types[i%len(types)]
		rar := rarities[i%len(rarities)]
		id := fmt.Sprintf("SYN-%03d", i)
		pool[id] = rawCard{
			ID: id, SetID: "A1", Name: fmt.Sprintf("Synth%03d", i),
			Rarity: rar.rarity, ExKind: rar.exKind, CardType: typ, Stage: "Basic", HP: 60,
			Attacks: []rawAttack{{Cost: typ[:1], Name: "Hit", Damage: "10"}},
		}
	}
	rawByID = pool
}

func TestDraftBotDeckReproducibleAndVariesBySeed(t *testing.T) {
	syntheticDraftPool(t)

	deckNames := func(seed uint64) []string {
		deck, err := draftBotDeck(seed)
		if err != nil {
			t.Fatalf("draftBotDeck(%d): %v", seed, err)
		}
		if len(deck) != draftDeckSize {
			t.Fatalf("draftBotDeck(%d): got %d cards, want %d", seed, len(deck), draftDeckSize)
		}
		names := make([]string, len(deck))
		for i, c := range deck {
			names[i] = c.Name
		}
		return names
	}

	seed1a := deckNames(1)
	seed1b := deckNames(1)
	seed2 := deckNames(2)

	if fmt.Sprint(seed1a) != fmt.Sprint(seed1b) {
		t.Errorf("same seed produced different decks:\n%v\n%v", seed1a, seed1b)
	}
	if fmt.Sprint(seed1a) == fmt.Sprint(seed2) {
		t.Errorf("different seeds produced the identical deck: %v", seed1a)
	}
}
