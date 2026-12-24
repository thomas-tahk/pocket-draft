package main

import "fmt"

// Go port of src/draft/offer.ts.

const (
	slotsPerPack = 5
	trainerSlots = 2 // Trainer cards in every pack (owner 2026-12-24)
	// repeatBoost multiplies the weight of a card held once, so a second copy
	// comes round often enough to build around.
	repeatBoost = 3.0
)

// pickWeighted mirrors offer.ts's pickWeighted. rng must return a value in
// [0, 1), same contract as the TS side's Rng (default Math.random).
func pickWeighted[T any](items []T, weights []float64, rng func() float64) T {
	total := 0.0
	for _, w := range weights {
		total += w
	}
	r := rng() * total
	for i, w := range weights {
		r -= w
		if r <= 0 {
			return items[i]
		}
	}
	return items[len(items)-1]
}

// rollTier mirrors offer.ts's rollTier.
func rollTier(rng func() float64) tier {
	weights := make([]float64, len(tierOrder))
	for i, t := range tierOrder {
		weights[i] = slotTierWeights[t]
	}
	return pickWeighted(tierOrder, weights, rng)
}

// offerBuilder is what the slots of one offer share.
type offerBuilder struct {
	byTier map[tier][]draftCard
	tally  typeTally
	syn    synergy
	held   map[string]int  // copies held by name
	shown  map[string]bool // names already in this offer
	holds  holdings        // what a Trainer's need can be met by
	basics bool            // only Pokémon that field a Basic (needsABasic)
	rng    func() float64
}

func newOfferBuilder(byTier map[tier][]draftCard, picks []draftCard, rng func() float64) *offerBuilder {
	held := copiesOwned(picks, poolIndex(byTier))
	return &offerBuilder{byTier, tallyTypes(picks), newSynergy(picks), held, map[string]bool{}, holdingsOf(picks), needsABasic(picks), rng}
}

// pick mirrors offer.ts's pickFrom: a weighted draw from the pool's cards of
// one kind, skipping names already in the offer or held twice, and Trainers the
// picks can't use. A name is exact: "Snorlax" and "Snorlax ex" stay distinct.
func (b *offerBuilder) pick(pool []draftCard, trainer bool) (draftCard, bool) {
	var eligible []draftCard
	var weights []float64
	for _, c := range pool {
		if (c.CardType == "Trainer") != trainer || b.shown[c.Name] || b.held[c.Name] >= maxCopies {
			continue
		}
		if trainer && !b.holds.meets(c) {
			continue
		}
		if b.basics && !givesBasic(c) { // no Trainer gives one
			continue
		}
		w := weightOf(c, b.tally, b.syn)
		if b.held[c.Name] > 0 {
			w *= repeatBoost
		}
		eligible, weights = append(eligible, c), append(weights, w)
	}
	if len(eligible) == 0 {
		return draftCard{}, false
	}
	return pickWeighted(eligible, weights, b.rng), true
}

// trainer draws from every Trainer at once, whatever its tier, for variety.
func (b *offerBuilder) trainer() (draftCard, bool) {
	var all []draftCard
	for _, t := range tierOrder {
		all = append(all, b.byTier[t]...)
	}
	return b.pick(all, true)
}

// pokemon draws from the target tier, stepping through the others if it has run
// out (e.g. no ex left).
func (b *offerBuilder) pokemon(target tier) (draftCard, bool) {
	if c, ok := b.pick(b.byTier[target], false); ok {
		return c, true
	}
	for _, t := range tierOrder {
		if t == target {
			continue
		}
		if c, ok := b.pick(b.byTier[t], false); ok {
			return c, true
		}
	}
	return draftCard{}, false
}

// card fills one slot with the wanted kind, else the other. A forced ex slot
// is a Pokémon slot of tier 1.
func (b *offerBuilder) card(wantTrainer, forcedEx bool) (draftCard, bool) {
	if wantTrainer {
		if c, ok := b.trainer(); ok {
			return c, true
		}
	}
	target := tier1
	if !forcedEx {
		target = rollTier(b.rng)
	}
	if c, ok := b.pokemon(target); ok {
		return c, true
	}
	return b.trainer()
}

// generateOffer mirrors offer.ts's generateOffer: one 5-card offer with
// trainerSlots Trainers in random slots, no name twice, and no name already
// held twice. No picks yet means pack 1, whose last slot is always an ex. A last
// pack with no Basic held is all Pokémon that field one.
func generateOffer(byTier map[tier][]draftCard, picks []draftCard, rng func() float64) ([]draftCard, error) {
	b := newOfferBuilder(byTier, picks, rng)
	offer := make([]draftCard, 0, slotsPerPack)
	open := slotsPerPack // slots a Trainer may still take
	if len(picks) == 0 {
		open--
	}
	need := trainerSlots
	for slot := 0; slot < slotsPerPack; slot++ {
		forcedEx := len(picks) == 0 && slot == slotsPerPack-1
		wantTrainer := !forcedEx && need > 0 && rng()*float64(open-slot) < float64(need)
		c, ok := b.card(wantTrainer, forcedEx)
		if !ok {
			return nil, fmt.Errorf("card pool exhausted while generating offer")
		}
		if c.CardType == "Trainer" {
			need--
		}
		offer = append(offer, c)
		b.shown[c.Name] = true
	}
	return offer, nil
}
