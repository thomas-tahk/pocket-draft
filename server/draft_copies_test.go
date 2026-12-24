package main

import "testing"

// Copies and offer balance (owner 2026-12-24, items 4 and 5). Mirrors
// src/draft/copies.spec.ts.

// seededDraft plays a 20-pick draft, calling each with every offer and the
// picks before it. The picker takes a card it already holds when offered.
func seededDraft(t *testing.T, seed uint64, each func(offer, picks []draftCard)) {
	t.Helper()
	byTier, byName := indexByTier(toDraftablePool()), nameIndex()
	rng := newDraftRng(seed)
	var picks []draftCard
	for round := 0; round < totalDraftPacks; round++ {
		offer, err := generateOffer(byTier, picks, rng.Float64)
		if err != nil {
			t.Fatalf("seed %d round %d: %v", seed, round, err)
		}
		each(offer, picks)
		pick := botPick(offer, picks, byName)
		held := copiesOwned(picks, nil)
		for _, c := range offer {
			if held[c.Name] == 1 {
				pick = c
			}
		}
		picks = append(picks, pick)
	}
}

func TestACardHeldTwiceIsNeverOfferedAndAHeldOnceCardComesBack(t *testing.T) {
	useRealCards(t)
	repeats := 0
	for seed := uint64(1); seed <= 20; seed++ {
		seededDraft(t, seed, func(offer, picks []draftCard) {
			held := copiesOwned(picks, nil)
			for _, c := range offer {
				if held[c.Name] >= 2 {
					t.Fatalf("seed %d: offered %q, held twice", seed, c.Name)
				}
				if held[c.Name] == 1 {
					repeats++
				}
			}
		})
	}
	if repeats == 0 {
		t.Error("no held card was ever offered again")
	}
}

func TestEveryPackHasTwoTrainersAndNoNameTwice(t *testing.T) {
	useRealCards(t)
	for seed := uint64(1); seed <= 20; seed++ {
		seededDraft(t, seed, func(offer, picks []draftCard) {
			trainers, names := 0, map[string]bool{}
			for _, c := range offer {
				if names[c.Name] {
					t.Fatalf("seed %d pick %d: %q twice in one pack", seed, len(picks)+1, c.Name)
				}
				names[c.Name] = true
				if c.CardType == "Trainer" {
					trainers++
				}
			}
			if trainers != trainerSlots {
				t.Fatalf("seed %d pick %d: %d Trainers in the pack, want %d", seed, len(picks)+1, trainers, trainerSlots)
			}
		})
	}
}

func TestCopiesOwnedCountsDraftedCardsAndTheirPreEvolutions(t *testing.T) {
	useRealCards(t)
	byName := nameIndex()
	card := func(name string) draftCard { return draftCard{rawCard: byName[name][0]} }
	one := copiesOwned([]draftCard{card("Charizard")}, byName)
	for _, n := range []string{"Charizard", "Charmeleon", "Charmander"} {
		if one[n] != 1 {
			t.Errorf("one Charizard: %s owned %d, want 1", n, one[n])
		}
	}
	two := copiesOwned([]draftCard{card("Vaporeon"), card("Jolteon"), card("Flareon")}, byName)
	if two["Eevee"] != 2 {
		t.Errorf("three Eeveelutions: Eevee owned %d, want the cap of 2", two["Eevee"])
	}
}

func TestBotDeckHoldsNoMoreCopiesThanItOwnsAndRunsRealTrainerCounts(t *testing.T) {
	useRealCards(t)
	trainers := 0
	for seed := uint64(1); seed <= botSeeds; seed++ {
		picks, deck, err := draftBotIDs(seed)
		if err != nil {
			t.Fatalf("seed %d: %v", seed, err)
		}
		drafted := make([]draftCard, len(picks))
		for i, id := range picks {
			drafted[i] = draftCard{rawCard: rawByID[id]}
		}
		owned, used := copiesOwned(drafted, nameIndex()), map[string]int{}
		for _, id := range deck {
			rc := rawByID[id]
			used[rc.Name]++
			if used[rc.Name] > owned[rc.Name] {
				t.Errorf("seed %d: deck holds %d %s, owns %d", seed, used[rc.Name], rc.Name, owned[rc.Name])
			}
			if rc.CardType == "Trainer" {
				trainers++
			}
		}
	}
	if mean := float64(trainers) / botSeeds; mean < 8 || mean > 10 {
		t.Errorf("bot decks run %.1f Trainers on average, want 8-10", mean)
	}
}
