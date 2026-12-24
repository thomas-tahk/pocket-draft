package main

import (
	"encoding/json"
	"math"
	"os"
	"reflect"
	"testing"
)

// The draft rules exist twice, in Go and in TS. This file holds what Go deals
// for a fixed rng; src/draft/parity.spec.ts holds the TS side to the same file.
// Rewrite it after a deliberate rule or card change:
//
//	PD_UPDATE_PARITY=1 go test -run TestDraftParityFile
const parityFile = "testdata/draft-parity.json"

type parityDraft struct {
	Seed     int        `json:"seed"`
	Offers   [][]string `json:"offers"`
	BotPicks []string   `json:"botPicks"`
	BotDeck  []string   `json:"botDeck"`
}

// goldenRng is a sequence both languages compute bit for bit.
func goldenRng(seed int) func() float64 {
	i := seed * 1000
	return func() float64 {
		i++
		return math.Mod(float64(i)*0.6180339887498949, 1)
	}
}

// The picker takes a card it holds once when offered, else slot (round*seed)%5.
func parityOffers(t *testing.T, seed int) [][]string {
	t.Helper()
	byTier, rng := indexByTier(toDraftablePool()), goldenRng(seed)
	var picks []draftCard
	var offers [][]string
	for round := 0; round < totalDraftPacks; round++ {
		offer, err := generateOffer(byTier, picks, rng)
		if err != nil {
			t.Fatal(err)
		}
		held, pick := copiesOwned(picks, nil), offer[round*seed%len(offer)]
		ids := make([]string, len(offer))
		for i := len(offer) - 1; i >= 0; i-- {
			ids[i] = offer[i].ID
			if held[offer[i].Name] == 1 {
				pick = offer[i]
			}
		}
		picks, offers = append(picks, pick), append(offers, ids)
	}
	return offers
}

func TestDraftParityFile(t *testing.T) {
	useRealCards(t)
	var drafts []parityDraft
	for seed := 1; seed <= 5; seed++ {
		picks, deck, err := draftBotIDs(uint64(seed))
		if err != nil {
			t.Fatal(err)
		}
		drafts = append(drafts, parityDraft{seed, parityOffers(t, seed), picks, deck})
	}
	if os.Getenv("PD_UPDATE_PARITY") == "1" {
		out, _ := json.Marshal(drafts)
		if err := os.WriteFile(parityFile, append(out, '\n'), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	raw, err := os.ReadFile(parityFile)
	if err != nil {
		t.Fatal(err)
	}
	var want []parityDraft
	if err := json.Unmarshal(raw, &want); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(drafts, want) {
		t.Errorf("%s no longer matches what Go deals; rerun with PD_UPDATE_PARITY=1 and check the TS spec", parityFile)
	}
}
