package main

import (
	"os"
	"testing"
)

// Offer balance and copies, 500 drafts (owner 2026-12-24, items 4 and 5):
//
//	PD_METRICS=1 go test -run TestDraftBalanceMetrics -v
//
// It measures; it asserts nothing. "repeat taker" is a stand-in for a player
// who takes a card again whenever it is offered.
func TestDraftBalanceMetrics(t *testing.T) {
	if os.Getenv("PD_METRICS") != "1" {
		t.Skip("set PD_METRICS=1 to print the draft-balance numbers")
	}
	useRealCards(t)
	byTier, byName := indexByTier(toDraftablePool()), nameIndex()
	for _, taker := range []bool{false, true} {
		var m balance
		for seed := uint64(1); seed <= metricsDrafts; seed++ {
			m.draft(t, seed, taker, byTier, byName)
		}
		label := "draft bot"
		if taker {
			label = "repeat taker"
		}
		m.report(t, label)
	}
}

type balance struct {
	slots, trainers                       [3]int
	emptyPacks, packs                     int
	offOnType, offTyped                   int
	pickTrainers, pickPairs               int
	deckTrainers, deckPairs, evolverDecks int
	evolvers, deckOnType, deckTyped       int
	distinctTrainers                      int
	dead, offeredTrainers                 [3]int
	deadInDeck                            int
}

func (m *balance) offer(offer, picks []draftCard, phase int) {
	tally, held, trainers := tallyTypes(picks), map[string]bool{}, 0
	for _, p := range picks {
		held[p.Name] = true
	}
	for _, c := range offer {
		m.slots[phase]++
		switch {
		case c.CardType == "Trainer":
			trainers++
			m.offeredTrainers[phase]++
			if !holdingsOf(picks).meets(c) {
				m.dead[phase]++
			}
		case c.CardType != "Colorless" && len(tally) > 0:
			m.offTyped++
			if tally[c.CardType] > 0 {
				m.offOnType++
			}
		}
	}
	m.trainers[phase] += trainers
	m.packs++
	if trainers == 0 {
		m.emptyPacks++
	}
}

func (m *balance) draft(t *testing.T, seed uint64, taker bool, byTier map[tier][]draftCard, byName map[string][]rawCard) {
	rng := newDraftRng(seed)
	picks, seenTrainer := []draftCard{}, map[string]bool{}
	for round := 0; round < totalDraftPacks; round++ {
		offer, err := generateOffer(byTier, picks, rng.Float64)
		if err != nil {
			t.Fatal(err)
		}
		m.offer(offer, picks, min(2, round/7))
		for _, c := range offer {
			if c.CardType == "Trainer" {
				seenTrainer[c.Name] = true
			}
		}
		pick := botPick(offer, picks, byName)
		if taker {
			for _, c := range offer {
				for _, p := range picks {
					if p.Name == c.Name {
						pick = c
					}
				}
			}
		}
		picks = append(picks, pick)
	}
	m.distinctTrainers += len(seenTrainer)
	m.final(picks, byName)
}

func (m *balance) final(picks []draftCard, byName map[string][]rawCard) {
	for _, g := range groupPicks(picks) {
		if g.times >= 2 {
			m.pickPairs++
		}
	}
	for _, p := range picks {
		if p.CardType == "Trainer" {
			m.pickTrainers++
		}
	}
	deck := botDeckIDs(picks, byName)
	copies, types, evolvers := map[string]int{}, map[string]int{}, 0
	for _, id := range deck {
		rc := rawByID[id]
		copies[rc.Name]++
		switch {
		case rc.CardType == "Trainer":
			m.deckTrainers++
		case rc.CardType != "Colorless":
			types[rc.CardType]++
			m.deckTyped++
		}
		if rc.EvolvesFrom != "" {
			evolvers++
		}
	}
	m.deadInDeck += deadTrainers(deck)
	for _, n := range copies {
		if n >= 2 {
			m.deckPairs++
		}
	}
	first, second := 0, 0
	for _, n := range types {
		if n > first {
			first, second = n, first
		} else if n > second {
			second = n
		}
	}
	m.deckOnType += first + second
	m.evolvers += evolvers
	if evolvers > 0 {
		m.evolverDecks++
	}
}

// deadTrainers counts the deck's Trainers whose need no Pokémon in it meets.
func deadTrainers(deck []string) int {
	var cards []draftCard
	for _, id := range deck {
		c, _ := enrichForDraft(rawByID[id])
		c.rawCard = rawByID[id]
		cards = append(cards, c)
	}
	held, dead := holdingsOf(cards), 0
	for _, c := range cards {
		if c.CardType == "Trainer" && !held.meets(c) {
			dead++
		}
	}
	return dead
}

func (m *balance) report(t *testing.T, label string) {
	pct := func(a, b int) float64 { return 100 * float64(a) / float64(max(1, b)) }
	per := func(a int) float64 { return float64(a) / metricsDrafts }
	t.Logf("%s: Trainer share of offers early %.1f%% mid %.1f%% late %.1f%%; packs with no Trainer %.1f%%; distinct Trainers offered per draft %.1f",
		label, pct(m.trainers[0], m.slots[0]), pct(m.trainers[1], m.slots[1]), pct(m.trainers[2], m.slots[2]), pct(m.emptyPacks, m.packs), per(m.distinctTrainers))
	t.Logf("%s: dead Trainer offers early %.1f%% mid %.1f%% late %.1f%%; dead Trainers in final decks %.1f%% (%.2f per deck)",
		label, pct(m.dead[0], m.offeredTrainers[0]), pct(m.dead[1], m.offeredTrainers[1]), pct(m.dead[2], m.offeredTrainers[2]), pct(m.deadInDeck, m.deckTrainers), per(m.deadInDeck))
	t.Logf("%s: offered typed Pokémon of an already-picked type %.1f%%", label, pct(m.offOnType, m.offTyped))
	t.Logf("%s: per draft: Trainer picks %.1f, pairs drafted %.1f", label, per(m.pickTrainers), per(m.pickPairs))
	t.Logf("%s: per final deck: Trainers %.1f, pairs %.1f, evolved cards %.1f; decks with an evolution %d/%d; typed Pokémon in the deck's top two types %.1f%%",
		label, per(m.deckTrainers), per(m.deckPairs), per(m.evolvers), m.evolverDecks, metricsDrafts, pct(m.deckOnType, m.deckTyped))
}
