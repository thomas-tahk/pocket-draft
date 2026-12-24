package main

// Go port of copiesOwned in src/draft/expansions.ts (owner 2026-12-24): one
// pick is one copy; a Pokémon's earlier stages come free, as many copies as you
// hold of the evolutions that bring them; never more than maxCopies of a name.

const maxCopies = 2

// chainNames is name and every name below it on its evolution chain, through
// every printing (a fossil Trainer is the bottom of its line).
func chainNames(name string, byName map[string][]rawCard) []string {
	names, seen := []string{name}, map[string]bool{name: true}
	for i := 0; i < len(names); i++ {
		for _, rc := range byName[names[i]] {
			if prev := rc.EvolvesFrom; prev != "" && !seen[prev] {
				seen[prev] = true
				names = append(names, prev)
			}
		}
	}
	return names
}

// copiesOwned is the copies held by name. With no byName, only the cards
// themselves count.
func copiesOwned(picks []draftCard, byName map[string][]rawCard) map[string]int {
	owned := map[string]int{}
	for _, p := range picks {
		for _, name := range chainNames(p.Name, byName) {
			owned[name] = min(owned[name]+1, maxCopies)
		}
	}
	return owned
}

// poolIndex maps each name in the offer pool to its printings there.
func poolIndex(byTier map[tier][]draftCard) map[string][]rawCard {
	byName := map[string][]rawCard{}
	for _, t := range tierOrder {
		for _, c := range byTier[t] {
			byName[c.Name] = append(byName[c.Name], c.rawCard)
		}
	}
	return byName
}
