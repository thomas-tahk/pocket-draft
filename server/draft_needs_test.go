package main

import (
	"reflect"
	"slices"
	"sort"
	"testing"
)

// Every Trainer in the draft pool and what it needs, read from its card text by
// draft_needs.go. Reviewed by eye: a wrong line here is a wrong offer.
var pokemonTrainers = map[string]string{
	"Acerola":                        "named Mimikyu, Mimikyu ex, Palossand",
	"Ancient Booster Energy Capsule": "Ancient",
	"Armor Fossil":                   "Armor Fossil",
	"Barry":                          "named Heracross, Snorlax, Snorlax ex, Staraptor",
	"Beast Wall":                     "Ultra Beast",
	"Beastite":                       "Ultra Beast",
	"Big Air Balloon":                "Stage 2",
	"Blaine":                         "named Magmar, Ninetales, Rapidash, Rapidash ex",
	"Brock":                          "named Golem, Onix",
	"Budding Expeditioner":           "named Mew ex",
	"Calem":                          "Mega ex",
	"Cheren":                         "named Stoutland, Watchog",
	"Claw Fossil":                    "Claw Fossil",
	"Clemont":                        "named Heliolisk, Magneton",
	"Clemont's Backpack":             "named Heliolisk, Magneton",
	"Cover Fossil":                   "Cover Fossil",
	"Cynthia":                        "named Garchomp, Garchomp ex, Togekiss",
	"Dome Fossil":                    "Dome Fossil",
	"Eevee Bag":                      "Eeveelutions",
	"Elegant Cape":                   "Stage 1",
	"Fantina":                        "named Drifblim, Mismagius, Mismagius ex",
	"Future Booster Energy Capsule":  "Future",
	"Gladion":                        "named Silvally, Type: Null",
	"Hala":                           "named Crabominable, Crabominable ex, Hariyama",
	"Hau":                            "named Decidueye ex, Incineroar ex, Primarina ex",
	"Helix Fossil":                   "Helix Fossil",
	"Iris":                           "named Haxorus",
	"Jasmine":                        "named Skarmory ex, Steelix",
	"Jaw Fossil":                     "Jaw Fossil",
	"Juliana":                        "Stage 2",
	"Kiawe":                          "named Alolan Marowak, Turtonator",
	"Koga":                           "named Muk, Weezing",
	"Lana":                           "named Araquanid",
	"Lillie":                         "Stage 2",
	"Lt. Surge":                      "named Electabuzz, Electrode, Raichu, Raichu ex",
	"Lusamine":                       "Ultra Beast",
	"Mallow":                         "named Shiinotic, Tsareena",
	"Marlon":                         "named Carracosta, Jellicent",
	"Memory Light":                   "Stage 1",
	"Nemona":                         "named Pawmot",
	"Old Amber":                      "Old Amber",
	"Piers":                          "named Galarian Obstagoon",
	"Plume Fossil":                   "Plume Fossil",
	"Professor Sada":                 "Ancient",
	"Professor Turo":                 "Future",
	"Psychic":                        "attack Psychic",
	"Puppy-Loving Girl":              "attack Puppy Pile",
	"Rare Candy":                     "Stage 2",
	"Root Fossil":                    "Root Fossil",
	"Sail Fossil":                    "Sail Fossil",
	"Serena":                         "Mega ex",
	"Sightseer":                      "Stage 1",
	"Skull Fossil":                   "Skull Fossil",
	"Skyla":                          "Stage 1",
	"Sophocles":                      "named Alolan Golem, Togedemaru, Vikavolt",
	"Team Galactic Grunt":            "named Croagunk, Glameow, Stunky",
	"Team Rocket's Researcher":       "Team Rocket",
	"Training Area":                  "Stage 1",
	"Volkner":                        "named Electivire, Luxray",
	"Wally":                          "Stage 2",
	"Whitney":                        "named Miltank",
}

var typeTrainers = map[string]string{
	"Adaman":             "Metal",
	"Arena of Antiquity": "Fighting",
	"Dark Pendant":       "Darkness",
	"Deceptive Needle":   "Darkness",
	"Diantha":            "Psychic",
	"Electric Generator": "Lightning",
	"Electrical Cord":    "Lightning",
	"Elemental Switch":   "Fire/Lightning/Water",
	"Erika":              "Grass",
	"Fisher":             "Water",
	"Fishing Net":        "Water",
	"Flame Patch":        "Fire",
	"Fragrant Forest":    "Grass",
	"Ilima":              "Colorless",
	"Inflatable Boat":    "Water",
	"Irida":              "Water",
	"Korrina":            "Fighting",
	"Leaf Cape":          "Grass",
	"Metal Core Barrier": "Metal",
	"Misty":              "Water",
	"Mythical Slab":      "Psychic",
	"Parasol Lady":       "Water",
	"Peculiar Plaza":     "Psychic",
	"Quick-Grow Extract": "Grass",
	"Soothing Shore":     "Water",
	"Steel Apron":        "Metal",
	"Wallace":            "Water",
}

var genericTrainers = []string{
	"Arcade",
	"Area Zero",
	"Arven",
	"Big Malasada",
	"Blue",
	"Bounded Field",
	"Cabbie",
	"Celestic Town Elder",
	"Clear Veil",
	"Copycat",
	"Cyrus",
	"Dawn",
	"Elesa",
	"Field Blower",
	"Giant Cape",
	"Giovanni",
	"Guzma",
	"Hand Scope",
	"Heavy Helmet",
	"Hiking Trail",
	"Hitting Hammer",
	"Iono",
	"Juggler",
	"Kid's Room",
	"Leaf",
	"Leftovers",
	"Lisia",
	"Looker",
	"Lucky Egg",
	"Lucky Ice Pop",
	"Lucky Mittens",
	"Lum Berry",
	"Lyra",
	"Maintenance",
	"Mars",
	"Mesagoza",
	"Nasty Notice",
	"Order Pad",
	"Penny",
	"Poison Barb",
	"Poké Ball",
	"Pokédex",
	"Pokémon Center Lady",
	"Pokémon Communication",
	"Pokémon Flute",
	"Potion",
	"Prank Spinner",
	"Professor's Research",
	"Protective Poncho",
	"Rainbow Cave",
	"Red",
	"Red Card",
	"Repel",
	"Rescue Scarf",
	"Rocky Helmet",
	"Rotom Dex",
	"Sabrina",
	"Silver",
	"Sitrus Berry",
	"Small Balloon",
	"Squirt Bottle",
	"Starting Plains",
	"Team Rocket Grunt",
	"Team Rocket's Boss",
	"Team Rocket's Goo-zooka",
	"Team Rocket's Master Plan",
	"Team Rocket's Thieving Machine",
	"Team Star Grunt",
	"Traveling Merchant",
	"Will",
	"X Speed",
}

func TestEveryPoolTrainerIsClassified(t *testing.T) {
	useRealCards(t)
	pokemon, typed, generic := map[string]string{}, map[string]string{}, []string{}
	for _, c := range toDraftablePool() {
		if c.CardType != "Trainer" {
			continue
		}
		switch need := needOf(c); need.kind {
		case needPokemon:
			pokemon[c.Name] = need.label
		case needType:
			typed[c.Name] = need.label
		default:
			if !slices.Contains(generic, c.Name) {
				generic = append(generic, c.Name)
			}
		}
	}
	sort.Strings(generic)
	if !reflect.DeepEqual(pokemon, pokemonTrainers) {
		t.Errorf("pokemon Trainers: %v", pokemon)
	}
	if !reflect.DeepEqual(typed, typeTrainers) {
		t.Errorf("type Trainers: %v", typed)
	}
	if !reflect.DeepEqual(generic, genericTrainers) {
		t.Errorf("generic Trainers: %q", generic)
	}
}

// offeredTrainers is every Trainer seen over many offers after the picks.
func offeredTrainers(t *testing.T, byTier map[tier][]draftCard, picks []draftCard) map[string]bool {
	t.Helper()
	rng, seen := newDraftRng(7), map[string]bool{}
	for i := 0; i < 2000; i++ {
		offer, err := generateOffer(byTier, picks, rng.Float64)
		if err != nil {
			t.Fatal(err)
		}
		for _, c := range offer {
			if c.CardType == "Trainer" {
				seen[c.Name] = true
			}
		}
	}
	return seen
}

func TestTrainerIsOfferedOnlyWhenThePicksCanUseIt(t *testing.T) {
	useRealCards(t)
	pool := toDraftablePool()
	byTier := indexByTier(pool)

	first := offeredTrainers(t, byTier, nil)
	for name := range first {
		if !slices.Contains(genericTrainers, name) {
			t.Errorf("pack 1 offered %s, which needs something", name)
		}
	}

	rapidash := pool[slices.IndexFunc(pool, func(c draftCard) bool { return c.Name == "Rapidash" && c.CardType == "Fire" })]
	seen := offeredTrainers(t, byTier, []draftCard{rapidash})
	for name, want := range map[string]bool{
		"Blaine": true, "Flame Patch": true, "Elegant Cape": true, "Potion": true,
		"Misty": false, "Nemona": false, "Rare Candy": false, "Helix Fossil": false,
	} {
		if seen[name] != want {
			t.Errorf("after Rapidash, %s offered = %v, want %v", name, seen[name], want)
		}
	}
}
