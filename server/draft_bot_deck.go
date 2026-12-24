package main

import (
	"sort"

	"github.com/thomas-tahk/pocket-draft/engine"
)

// The bot's deck is built to be playable, not strong: it keeps to two attack
// types, drafts lines it can finish, and fills in the free under-evolutions
// the way a human does at deckbuild. The bot is only a
// practice opponent (docs/VISION.md), so these are simple rules, no lookahead.

const (
	botMaxAttackTypes = 2
	botTrainerPicks   = 9 // Trainers the draft takes before preferring Pokémon again
	botSecondCopy     = 4 // score bonus for a card the draft already holds one copy of
)

type typeSet map[engine.Energy]bool

// costTypes is the typed (non-Colorless) Energy the card's attacks ask for.
func costTypes(rc rawCard) typeSet {
	types := typeSet{}
	for _, a := range rc.Attacks {
		for _, e := range parseCost(a.Cost) {
			if e != engine.Colorless {
				types[e] = true
			}
		}
	}
	return types
}

// fits reports whether adding the card's types keeps the deck within the cap.
func (have typeSet) fits(rc rawCard) bool {
	return have.fitsWithin(rc, botMaxAttackTypes)
}

func (have typeSet) fitsWithin(rc rawCard, limit int) bool {
	n := len(have)
	for e := range costTypes(rc) {
		if !have[e] {
			n++
		}
	}
	return n <= limit
}

// has reports whether every typed Energy the card asks for is already drafted.
func (have typeSet) has(rc rawCard) bool {
	for e := range costTypes(rc) {
		if !have[e] {
			return false
		}
	}
	return true
}

func (have typeSet) add(rc rawCard) {
	for e := range costTypes(rc) {
		have[e] = true
	}
}

// botPick takes the best card of the offer: Pokémon that keep the deck to two
// attack types, the shortest evolution lines first, and about nine Trainers,
// with a second copy preferred. A card that would add a third type scores 0 and
// is dropped when the deck is built. Ties go to the earliest card in the offer.
func botPick(offer, picks []draftCard, byName map[string][]rawCard) draftCard {
	have, trainers := typeSet{}, 0
	for _, p := range picks {
		if p.CardType == "Trainer" {
			trainers++
		} else {
			have.add(p.rawCard)
		}
	}
	owned := copiesOwned(picks, byName)
	best, bestScore := offer[0], -1
	for _, c := range offer {
		if owned[c.Name] >= maxCopies {
			continue
		}
		s := botPickScore(c, have, trainers, byName)
		if s > 1 && owned[c.Name] == 1 {
			s += botSecondCopy
		}
		if s > bestScore {
			best, bestScore = c, s
		}
	}
	return best
}

func isFossil(rc rawCard) bool { return fossilText.MatchString(rc.TrainerText) }

// usableTrainer is false for a Trainer that needs a type the draft lacks. A
// fossil is only the bottom of a line, so it isn't counted either.
func usableTrainer(c draftCard, have typeSet) bool {
	if isFossil(c.rawCard) {
		return false
	}
	types := supportTypes(c)
	for _, name := range types {
		if e, ok := energyByName(name); ok && have[e] {
			return true
		}
	}
	return len(types) == 0 || len(have) == 0
}

func botPickScore(c draftCard, have typeSet, trainers int, byName map[string][]rawCard) int {
	if c.CardType == "Trainer" {
		if trainers < botTrainerPicks && usableTrainer(c, have) {
			return 11
		}
		return 1
	}
	if !have.fits(c.rawCard) {
		return 0
	}
	line := lineFrom(c.rawCard, have, byName)
	if line == nil {
		return 0 // an evolution whose earlier stage can't be had
	}
	score := 12 - len(line)
	if c.IsEx {
		score++
	}
	if !have.has(c.rawCard) && len(have) > 0 {
		score-- // prefer staying inside the types already drafted
	}
	return score
}

// nameIndex maps a card name to every printing, lowest id first.
func nameIndex() map[string][]rawCard {
	ids := make([]string, 0, len(rawByID))
	for id := range rawByID {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	byName := map[string][]rawCard{}
	for _, id := range ids {
		byName[rawByID[id].Name] = append(byName[rawByID[id].Name], rawByID[id])
	}
	return byName
}

// lineFrom is the card's chain from its Basic up to itself, using for each
// earlier stage the first working printing whose types fit. Nil when a stage
// has no such printing.
func lineFrom(rc rawCard, have typeSet, byName map[string][]rawCard) []rawCard {
	line := []rawCard{rc}
	for rc.EvolvesFrom != "" {
		prev, ok := firstFitting(byName[rc.EvolvesFrom], have)
		if !ok {
			return nil
		}
		line = append([]rawCard{prev}, line...)
		rc = prev
	}
	return line
}

func firstFitting(printings []rawCard, have typeSet) (rawCard, bool) {
	for _, rc := range printings {
		if textWorks(rc) && have.fits(rc) {
			return rc, true
		}
	}
	return rawCard{}, false
}

// botDeckBuilder accumulates a legal 20-card id list from what was drafted.
type botDeckBuilder struct {
	ids    []string
	count  map[string]int // copies in the deck by card name
	owned  map[string]int // copies held by card name
	types  typeSet
	byName map[string][]rawCard
	limit  int // attack types allowed; raised only when the picks can't fill 20
}

// addCopies adds up to n more copies of the line's top card, each earlier stage
// matching it, never past what is owned. Nothing is added if it would overflow
// 20 cards or add a third attack type.
func (b *botDeckBuilder) addCopies(line []rawCard, n int) {
	if line == nil {
		return
	}
	top := line[len(line)-1].Name
	target := min(b.count[top]+n, b.owned[top])
	need, trial := 0, typeSet{}
	for e := range b.types {
		trial[e] = true
	}
	for _, rc := range line {
		if !trial.fitsWithin(rc, b.limit) {
			return
		}
		trial.add(rc)
		need += max(0, min(target, b.owned[rc.Name])-b.count[rc.Name])
	}
	if len(b.ids)+need > draftDeckSize {
		return
	}
	b.types = trial
	for _, rc := range line {
		for b.count[rc.Name] < min(target, b.owned[rc.Name]) {
			b.ids = append(b.ids, rc.ID)
			b.count[rc.Name]++
		}
	}
}

// pickGroup is one distinct picked card and how many times it was picked.
type pickGroup struct {
	card  draftCard
	times int
}

// groupPicks collapses the picks by name, keeping first-pick order.
func groupPicks(picks []draftCard) []pickGroup {
	var groups []pickGroup
	index := map[string]int{}
	for _, p := range picks {
		if i, ok := index[p.Name]; ok {
			groups[i].times++
			continue
		}
		index[p.Name] = len(groups)
		groups = append(groups, pickGroup{p, 1})
	}
	return groups
}

// line is the group's card with the stages below it, printings that fit the
// deck's types so far (any, once the type limit is lifted).
func (b *botDeckBuilder) line(g pickGroup) []rawCard {
	if g.card.CardType == "Trainer" {
		return []rawCard{g.card.rawCard}
	}
	have := b.types
	if b.limit > botMaxAttackTypes {
		have = typeSet{}
	}
	return lineFrom(g.card.rawCard, have, b.byName)
}

// rankGroups splits the picks into Pokémon and Trainers (not fossils), each
// with those picked twice first, then in pick order.
func rankGroups(picks []draftCard) (pokemon, trainers []pickGroup) {
	for _, g := range groupPicks(picks) {
		switch {
		case g.card.CardType != "Trainer":
			pokemon = append(pokemon, g)
		case !isFossil(g.card.rawCard):
			trainers = append(trainers, g)
		}
	}
	for _, groups := range [][]pickGroup{pokemon, trainers} {
		sort.SliceStable(groups, func(i, j int) bool { return groups[i].times > groups[j].times })
	}
	return pokemon, trainers
}

// fill adds what is left one card at a time, lower stages first, so a line that
// didn't fit whole still fills the last slots.
func (b *botDeckBuilder) fill(groups []pickGroup) {
	for pass := 0; pass < maxCopies; pass++ {
		for _, g := range groups {
			line := b.line(g)
			for i := range line {
				b.addCopies(line[:i+1], 1)
			}
		}
	}
}

// fillFrom builds the deck around its Trainers and pairs: up to botTrainerPicks
// Trainer cards, then Pokémon lines, then whatever else was drafted.
func (b *botDeckBuilder) fillFrom(picks []draftCard) {
	pokemon, trainers := rankGroups(picks)
	for _, g := range trainers {
		b.addCopies(b.line(g), min(g.times, botTrainerPicks-len(b.ids)))
	}
	for _, g := range pokemon {
		b.addCopies(b.line(g), maxCopies)
	}
	b.fill(pokemon)
	b.fill(trainers)
	b.fill(groupPicks(picks)) // a fossil, if nothing else is left
}

// botDeckIDs turns the bot's draft picks into 20 card ids, holding no more of a
// name than the draft owns: Trainers, each Pokémon pick with its
// under-evolutions, then the rest. A draft that can't fill 20 inside two attack
// types opens up to all of them, and as a last resort fields a short deck.
func botDeckIDs(picks []draftCard, byName map[string][]rawCard) []string {
	owned := copiesOwned(picks, byName)
	var b *botDeckBuilder
	for _, limit := range []int{botMaxAttackTypes, int(engine.Metal) + 1} {
		b = &botDeckBuilder{count: map[string]int{}, owned: owned, types: typeSet{}, byName: byName, limit: limit}
		b.fillFrom(picks)
		if len(b.ids) == draftDeckSize {
			break
		}
	}
	return b.ids
}
