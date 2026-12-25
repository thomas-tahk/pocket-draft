package main

import (
	"fmt"
	"math/rand/v2"

	"github.com/thomas-tahk/pocket-draft/engine"
)

// totalDraftPacks mirrors draftStore.ts's TOTAL_PACKS; draftDeckSize mirrors
// its DECK_SIZE (also the fixed 20 deckFromIDs requires).
const (
	totalDraftPacks = 20
	draftDeckSize   = 20
)

// newDraftRng builds a seeded, reproducible source for the bot's draft — the
// same PCG construction engine/rng.go uses (ADR-0005), so a bot deck is
// reproducible per game seed. engine.rng is unexported, so this is a
// same-shaped sibling rather than a shared type.
func newDraftRng(seed uint64) *rand.Rand {
	return rand.New(rand.NewPCG(seed, seed^0x9e3779b97f4a7c15))
}

// draftBotDeck runs the actual pick-1-of-5×20 draft over the same draftable
// pool and tier-weighted offer algorithm the client's draft uses
// (src/stores/draftStore.ts, src/draft/offer.ts), choosing with botPick in place
// of a human tap. It then builds a legal 20-card deck from the 20 picks plus
// their free under-evolutions (botDeckIDs) and hands the result to deckFromIDs
// for the same legality/engine-modeling a human's finalized deck gets.
func draftBotDeck(seed uint64) ([]engine.Card, error) {
	_, ids, err := draftBotIDs(seed)
	if err != nil {
		return nil, err
	}
	return deckFromIDs(ids)
}

// draftBotIDs is draftBotDeck's draft as card ids: the 20 picks and the 20-card
// deck built from them.
func draftBotIDs(seed uint64) (picks, deck []string, err error) {
	pool := toDraftablePool()
	if len(pool) == 0 {
		return nil, nil, fmt.Errorf("draft bot deck: empty draftable pool")
	}
	byTier := indexByTier(pool)
	byName := nameIndex()
	rng := newDraftRng(seed)

	drafted := make([]draftCard, 0, totalDraftPacks)
	for round := 0; round < totalDraftPacks; round++ {
		offer, err := generateOffer(byTier, drafted, rng.Float64)
		if err != nil {
			return nil, nil, fmt.Errorf("draft bot deck: round %d: %w", round, err)
		}
		drafted = append(drafted, botPick(offer, drafted, byName))
	}
	for _, c := range drafted {
		picks = append(picks, c.ID)
	}
	return picks, botDeckIDs(drafted, byName), nil
}
