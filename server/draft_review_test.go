package main

import (
	"reflect"
	"testing"
)

// A player who takes a Trainer every time it can still builds a legal deck: the
// last pack is all Pokémon that field a Basic.
func TestAlwaysTrainerPickerEndsWithALegalDeck(t *testing.T) {
	useRealCards(t)
	byTier, byName := indexByTier(toDraftablePool()), nameIndex()
	for seed := uint64(1); seed <= 300; seed++ {
		rng := newDraftRng(seed)
		var picks []draftCard
		for round := 0; round < totalDraftPacks; round++ {
			offer, err := generateOffer(byTier, picks, rng.Float64)
			if err != nil {
				t.Fatal(err)
			}
			pick := offer[0]
			for _, c := range offer {
				if c.CardType == "Trainer" {
					pick = c
					break
				}
			}
			picks = append(picks, pick)
		}
		deck := botDeckIDs(picks, byName)
		count, basic := map[string]int{}, false
		for _, id := range deck {
			rc := rawByID[id]
			count[rc.Name]++
			basic = basic || (rc.CardType != "Trainer" && rc.Stage == "Basic")
			if count[rc.Name] > maxCopies {
				t.Fatalf("seed %d: %d copies of %s", seed, count[rc.Name], rc.Name)
			}
		}
		if len(deck) != draftDeckSize || !basic {
			t.Fatalf("seed %d: deck of %d, Basic Pokémon %v", seed, len(deck), basic)
		}
	}
}

// A printing identical to a built one is built too.
func TestNoUnbuiltPrintingMatchesABuiltOne(t *testing.T) {
	useRealCards(t)
	built := map[string][]rawCard{}
	for _, rc := range rawByID {
		if textWorks(rc) {
			built[rc.Name] = append(built[rc.Name], rc)
		}
	}
	for id, rc := range rawByID {
		if textWorks(rc) {
			continue
		}
		for _, w := range built[rc.Name] {
			if functionalSignature(draftCard{rawCard: rc}) == functionalSignature(draftCard{rawCard: w}) {
				t.Errorf("%s %s is unbuilt but matches %s", id, rc.Name, w.ID)
				break
			}
		}
	}
}

func TestTrainerNeedIsMetByTheWholeLineAndExactNames(t *testing.T) {
	useRealCards(t)
	pool := toDraftablePool()
	for _, tc := range []struct {
		trainer, pick string
		want          bool
	}{
		{"Psychic", "B1-121", true},                             // Indeedee ex has the attack
		{"Ilima", poolCard(t, pool, "Vaporeon").ID, true},       // Eevee comes free
		{"Barry", rawDraftCardNamed(t, "Snorlax ex").ID, false}, // names Snorlax only
		{"Blaine", poolCard(t, pool, "Rapidash").ID, true},
		{"Quick-Grow Extract", "A2-090", false},                        // Wormadam is Fighting
		{"Quick-Grow Extract", poolCard(t, pool, "Kartana").ID, false}, // never evolves
		{"Quick-Grow Extract", rawDraftCardNamed(t, "Venusaur").ID, true},
	} {
		tr := rawDraftCardNamed(t, tc.trainer)
		if got := holdingsOf([]draftCard{rawDraftCard(t, tc.pick)}).meets(tr); got != tc.want {
			t.Errorf("%s met by %s = %v, want %v", tc.trainer, rawByID[tc.pick].Name, got, tc.want)
		}
	}
}

func rawDraftCardNamed(t *testing.T, name string) draftCard {
	t.Helper()
	printings := nameIndex()[name]
	if len(printings) == 0 {
		t.Fatalf("no card named %s", name)
	}
	return rawDraftCard(t, printings[0].ID)
}

// draft-pool.json tells src/draft/offer.ts which Pokémon field no Basic.
func TestFossilLinesAreThoseWithoutABasic(t *testing.T) {
	useRealCards(t)
	pool := toDraftablePool()
	got := map[string]bool{}
	for _, id := range fossilLineIDs(pool) {
		got[rawByID[id].Name] = true
	}
	want := map[string]bool{}
	for _, c := range pool {
		if c.CardType != "Trainer" && !givesBasic(c) {
			want[c.Name] = true
		}
	}
	if givesBasic(rawDraftCard(t, "B4-081")) {
		t.Error("Anorith comes from the Claw Fossil: it gives no Basic")
	}
	if !reflect.DeepEqual(got, want) || got["Vaporeon"] {
		t.Errorf("fossil lines = %v, want %v", got, want)
	}
}
