package main

import (
	"regexp"
	"slices"
	"sort"
	"strings"
	"sync"
)

// What a Trainer needs you to hold before a draft offers it (owner 2026-12-24:
// Trainer slots must not be dead cards). Read from the card text:
//   - "pokemon": it only works with certain Pokémon (named, or a kind such as
//     Stage 2 or Ultra Beast): offered once a pick's line has one.
//   - "type": it only works with a type: offered once a pick is that type.
//   - "generic": always offered.
//
// Go is the source of truth: the answers go into public/data/draft-pool.json
// ("trainerNeeds"), which src/draft/offer.ts reads.

const (
	needGeneric = "generic"
	needType    = "type"
	needPokemon = "pokemon"
)

type trainerNeed struct {
	kind  string
	label string // what it needs, for the reviewed table in the test
	types []string
	// fits reports whether a Pokémon on a pick's line will do.
	fits func(c draftCard) bool
}

// attackNeeds are the Trainers that want a Pokémon with a certain attack.
var attackNeeds = map[string]string{"Puppy-Loving Girl": "Puppy Pile", "Psychic": "Psychic"}

var stageInText = regexp.MustCompile(`Stage ([12]) (Pokémon|Pokemon|card)`)

func pokemonNeed(label string, fits func(draftCard) bool) trainerNeed {
	return trainerNeed{kind: needPokemon, label: label, fits: fits}
}

// kindNeed is the need the text states as a kind of Pokémon, not by name.
func kindNeed(c draftCard) (trainerNeed, bool) {
	if groups := nicheByTrainer[c.Name]; len(groups) > 0 {
		return pokemonNeed(nicheGroups[groups[0]].label, func(p draftCard) bool {
			return slices.ContainsFunc(nicheGroupsOf(p), func(g int) bool { return slices.Contains(groups, g) })
		}), true
	}
	if attack, ok := attackNeeds[c.Name]; ok {
		return pokemonNeed("attack "+attack, func(p draftCard) bool { return attackNamed(p, attack) }), true
	}
	switch {
	case strings.Contains(c.TrainerText, "[G] Pokémon from your deck that evolves from"):
		return pokemonNeed("Grass evolution", grassEvolution), true
	case strings.Contains(c.TrainerText, "Mega Evolution Pokémon ex") && !strings.Contains(c.TrainerText, "aren't Mega"):
		return pokemonNeed("Mega ex", func(p draftCard) bool { return p.IsMegaEx }), true
	case strings.Contains(c.TrainerText, "has “Team Rocket” in its name"):
		return pokemonNeed("Team Rocket", func(p draftCard) bool { return strings.Contains(p.Name, "Team Rocket") }), true
	}
	return stageNeed(c.TrainerText)
}

// grassEvolution: a Grass Pokémon that evolves from a Grass one (Quick-Grow
// Extract).
func grassEvolution(p draftCard) bool {
	return p.CardType == "Grass" && slices.ContainsFunc(lowerStages(p), func(below draftCard) bool {
		return below.Name == p.EvolvesFrom && below.CardType == "Grass"
	})
}

func stageNeed(text string) (trainerNeed, bool) {
	lowest := ""
	if m := stageInText.FindStringSubmatch(text); m != nil {
		lowest = m[1]
	} else if strings.Contains(text, "previous Evolutions") {
		lowest = "1"
	}
	if lowest == "" {
		return trainerNeed{}, false
	}
	return pokemonNeed("Stage "+lowest, func(p draftCard) bool {
		return p.Stage == "Stage "+lowest
	}), true
}

func attackNamed(c draftCard, name string) bool {
	for _, a := range c.Attacks {
		if a.Name == name {
			return true
		}
	}
	return false
}

// namedNeed is the need of a Trainer whose text names Pokémon.
func namedNeed(c draftCard) (trainerNeed, bool) {
	var named []string
	for _, name := range currentSupportIndex().names {
		// Exact, like the card's effect: "Snorlax" doesn't name Snorlax ex.
		if textNames(c.TrainerText, name) && strings.Contains(c.TrainerText, name) {
			named = append(named, name)
		}
	}
	if len(named) == 0 {
		return trainerNeed{}, false
	}
	return pokemonNeed("named "+strings.Join(named, ", "), func(p draftCard) bool {
		return slices.Contains(named, p.Name)
	}), true
}

func typeNeed(c draftCard) (trainerNeed, bool) {
	if notTypeSupport[c.Name] {
		return trainerNeed{}, false
	}
	types := slices.Clone(namedTypes(c))
	if strings.Contains(c.TrainerText, "[C] Pokémon") {
		types = append(types, "Colorless")
	}
	sort.Strings(types)
	return trainerNeed{kind: needType, label: strings.Join(types, "/"), types: types}, len(types) > 0
}

var needCache sync.Map // card id and text -> trainerNeed

func needOf(c draftCard) trainerNeed {
	key := c.ID + "|" + c.TrainerText
	if cached, ok := needCache.Load(key); ok {
		return cached.(trainerNeed)
	}
	need := trainerNeed{kind: needGeneric}
	for _, read := range []func(draftCard) (trainerNeed, bool){kindNeed, namedNeed, typeNeed} {
		if n, ok := read(c); ok {
			need = n
			break
		}
	}
	needCache.Store(key, need)
	return need
}

// holdings is what the picks offer a Trainer's need: every Pokémon on each
// pick's line, since the lower stages come free.
type holdings []draftCard

func holdingsOf(picks []draftCard) holdings {
	var h holdings
	for _, p := range picks {
		if p.CardType == "Trainer" {
			continue
		}
		h = append(append(h, p), lowerStages(p)...)
	}
	return h
}

var stagesCache sync.Map // name -> []draftCard

// lowerStages is every working printing below p on its evolution line.
func lowerStages(p draftCard) []draftCard {
	if p.EvolvesFrom == "" {
		return nil
	}
	if cached, ok := stagesCache.Load(p.Name); ok {
		return cached.([]draftCard)
	}
	byName := currentSupportIndex().byName
	var out []draftCard
	for _, name := range chainNames(p.EvolvesFrom, byName) {
		for _, rc := range byName[name] {
			if rc.CardType != "Trainer" && textWorks(rc) {
				out = append(out, draftCard{rawCard: rc, IsEx: rc.ExKind == "ex" || rc.ExKind == "mega-ex", IsMegaEx: rc.ExKind == "mega-ex"})
			}
		}
	}
	stagesCache.Store(p.Name, out)
	return out
}

// meets reports whether the holdings can use the Trainer c.
func (h holdings) meets(c draftCard) bool {
	need := needOf(c)
	switch need.kind {
	case needType:
		return slices.ContainsFunc(h, func(p draftCard) bool { return slices.Contains(need.types, p.CardType) })
	case needPokemon:
		return slices.ContainsFunc(h, need.fits)
	}
	return true
}

// trainerNeedsByName is every pool Trainer that is not generic, by name, with
// the ids of the pool Pokémon that meet its need.
func trainerNeedsByName(pool []draftCard) map[string][]string {
	out := map[string][]string{}
	for _, c := range pool {
		if c.CardType == "Trainer" && needOf(c).kind != needGeneric {
			out[c.Name] = pokemonMeeting(c, pool)
		}
	}
	return out
}

func pokemonMeeting(c draftCard, pool []draftCard) []string {
	ids := []string{}
	for _, p := range pool {
		if p.CardType != "Trainer" && holdingsOf([]draftCard{p}).meets(c) {
			ids = append(ids, p.ID)
		}
	}
	return ids
}
