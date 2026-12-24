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
	// fits reports whether a Pokémon, with the names on its line, will do.
	fits func(c draftCard, line []string) bool
}

// attackNeeds are the Trainers that want a Pokémon with a certain attack.
var attackNeeds = map[string]string{"Puppy-Loving Girl": "Puppy Pile", "Psychic": "Psychic"}

var stageInText = regexp.MustCompile(`Stage ([12]) (Pokémon|Pokemon|card)`)

func pokemonNeed(label string, fits func(draftCard, []string) bool) trainerNeed {
	return trainerNeed{kind: needPokemon, label: label, fits: fits}
}

// kindNeed is the need the text states as a kind of Pokémon, not by name.
func kindNeed(c draftCard) (trainerNeed, bool) {
	if groups := nicheByTrainer[c.Name]; len(groups) > 0 {
		return pokemonNeed(nicheGroups[groups[0]].label, func(p draftCard, _ []string) bool {
			return slices.ContainsFunc(nicheGroupsOf(p), func(g int) bool { return slices.Contains(groups, g) })
		}), true
	}
	if attack, ok := attackNeeds[c.Name]; ok {
		return pokemonNeed("attack "+attack, func(p draftCard, _ []string) bool { return attackNamed(p, attack) }), true
	}
	switch {
	case strings.Contains(c.TrainerText, "Mega Evolution Pokémon ex") && !strings.Contains(c.TrainerText, "aren't Mega"):
		return pokemonNeed("Mega ex", func(p draftCard, _ []string) bool { return p.IsMegaEx }), true
	case strings.Contains(c.TrainerText, "has “Team Rocket” in its name"):
		return pokemonNeed("Team Rocket", func(p draftCard, _ []string) bool { return strings.Contains(p.Name, "Team Rocket") }), true
	}
	return stageNeed(c.TrainerText)
}

// stageNeed: a Stage 2 pick also brings its Stage 1.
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
	return pokemonNeed("Stage "+lowest, func(p draftCard, _ []string) bool {
		return p.Stage == "Stage 2" || (lowest == "1" && p.Stage == "Stage 1")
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
		if textNames(c.TrainerText, name) {
			named = append(named, name)
		}
	}
	if len(named) == 0 {
		return trainerNeed{}, false
	}
	return pokemonNeed("named "+strings.Join(named, ", "), func(_ draftCard, line []string) bool {
		return slices.ContainsFunc(line, func(n string) bool { return slices.Contains(named, n) })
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

// holdings is what the picks offer a Trainer's need.
type holdings struct {
	picks []draftCard
	lines [][]string // names on each pick's line, itself first
}

func holdingsOf(picks []draftCard) holdings {
	byName := currentSupportIndex().byName
	h := holdings{}
	for _, p := range picks {
		if p.CardType == "Trainer" {
			continue
		}
		line := chainNames(p.Name, byName)
		if p.EvolvesFrom != "" {
			line = append(line, chainNames(p.EvolvesFrom, byName)...)
		}
		h.picks, h.lines = append(h.picks, p), append(h.lines, line)
	}
	return h
}

// meets reports whether the holdings can use the Trainer c.
func (h holdings) meets(c draftCard) bool {
	need := needOf(c)
	for i, p := range h.picks {
		if need.kind == needType && slices.Contains(need.types, p.CardType) {
			return true
		}
		if need.kind == needPokemon && need.fits(p, h.lines[i]) {
			return true
		}
	}
	return need.kind == needGeneric
}

// poolNeed is one Trainer's need as draft-pool.json carries it.
type poolNeed struct {
	Types   []string `json:"types,omitempty"`
	Pokemon []string `json:"pokemon"` // ids of the pool Pokémon that will do; null for a type need
}

// trainerNeedsByName is every pool Trainer that is not generic, by name.
func trainerNeedsByName(pool []draftCard) map[string]poolNeed {
	out := map[string]poolNeed{}
	for _, c := range pool {
		if c.CardType != "Trainer" || needOf(c).kind == needGeneric {
			continue
		}
		out[c.Name] = poolNeed{Types: needOf(c).types, Pokemon: pokemonMeeting(c, pool)}
	}
	return out
}

// pokemonMeeting is the ids of the pool Pokémon that meet a pokemon need.
func pokemonMeeting(c draftCard, pool []draftCard) []string {
	if needOf(c).kind != needPokemon {
		return nil
	}
	ids := []string{}
	for _, p := range pool {
		if p.CardType != "Trainer" && holdingsOf([]draftCard{p}).meets(c) {
			ids = append(ids, p.ID)
		}
	}
	return ids
}
