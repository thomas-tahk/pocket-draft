package main

// A deck needs a Basic Pokémon, and Trainers alone can't give one.

// givesBasic reports whether a pick of c lets the deck field a Basic Pokémon:
// it is one, or one on its line comes free. A fossil line has none.
func givesBasic(c draftCard) bool {
	if c.CardType == "Trainer" {
		return false
	}
	byName := currentSupportIndex().byName
	for _, name := range chainNames(c.Name, byName) {
		for _, rc := range byName[name] {
			if rc.CardType != "Trainer" && rc.Stage == "Basic" {
				return true
			}
		}
	}
	return c.Stage == "Basic"
}

// fossilLineIDs is the pool Pokémon that give no Basic, for draft-pool.json.
func fossilLineIDs(pool []draftCard) []string {
	ids := []string{}
	for _, c := range pool {
		if c.CardType != "Trainer" && !givesBasic(c) {
			ids = append(ids, c.ID)
		}
	}
	return ids
}

// needsABasic reports the last pack of a draft that holds no Basic yet.
func needsABasic(picks []draftCard) bool {
	if len(picks) != totalDraftPacks-1 {
		return false
	}
	for _, p := range picks {
		if givesBasic(p) {
			return false
		}
	}
	return true
}
