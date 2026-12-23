package main

import (
	"maps"
	"os"
	"slices"
	"sort"
	"strconv"
	"strings"
	"testing"

	"github.com/thomas-tahk/pocket-draft/engine"
)

// healSeeds are battles where a Pokémon out of HP still gets its flip, because a
// heal at the same Checkup can save it: too rare to leave to the other seeds.
var healSeeds = []int{375, 385}

// Every coin flip of real bot battles, played out both ways. A flip the game
// skips must make no difference; a flip at the end of a turn that makes none
// must be skipped. Other flips that made none are listed with -v, for a look.
// PD_FLIPS_N sets how many battles, PD_FLIPS_FROM the first seed.
func TestOnlyPointlessFlipsAreSkipped(t *testing.T) {
	useRealCards(t)
	from, n := envInt("PD_FLIPS_FROM", 1), envInt("PD_FLIPS_N", 60)
	count := flipCount{same: map[string]int{}}
	seeds := healSeeds
	for seed := from; seed < from+n; seed++ {
		seeds = append(seeds, seed)
	}
	for _, seed := range seeds {
		if seed%4 == 0 {
			botVsBot(t, uint64(seed)) // ordinary drafted decks
		} else {
			conditionBattle(t, uint64(seed))
		}
		count.checkGame(t, seed)
	}
	if count.skipped == 0 {
		t.Error("no battle met a pointless flip, so this proved nothing")
	}
	if count.healed == 0 {
		t.Error("no battle met a flip that a heal makes matter: find new healSeeds")
	}
	t.Logf("%d battles, %d flips: %d skipped, %d shown", len(seeds), count.skipped+count.shown, count.skipped, count.shown)
	for _, line := range count.sameLines() {
		t.Log(line)
	}
}

// conditionBattle is a bot battle between decks full of Burn, Sleep and
// end-of-turn Abilities: drafted decks hold too few to meet the edge cases.
func conditionBattle(t *testing.T, seed uint64) {
	t.Helper()
	var decks [2][]engine.Card
	for i := range decks {
		deck, err := deckFromIDs(conditionDeckIDs(seed*2 + uint64(i)))
		if err != nil {
			t.Fatalf("seed %d: %v", seed, err)
		}
		decks[i] = deck
	}
	game = engine.NewGame(seed, decks[0], decks[1])
	playBotGame(t, seed)
}

// conditionDeckIDs is two copies each of whole evolution lines of one type
// whose text names a condition or the end of the turn, a Garganacl line (heals
// every Pokémon at the Checkup) in every third deck.
func conditionDeckIDs(seed uint64) []string {
	rng, byName := newDraftRng(seed), nameIndex()
	kind := []string{"Fire", "Psychic", "Grass", "Darkness", "Water", "Colorless"}[rng.IntN(6)]
	lines := conditionLines(kind, byName)
	rng.Shuffle(len(lines), func(i, j int) { lines[i], lines[j] = lines[j], lines[i] })
	if seed%3 == 0 {
		lines = append([][]string{lineIDs(byName["Garganacl"][0], byName)}, lines...)
	}
	var ids []string
	used := map[string]bool{}
	for _, line := range append(lines, basicLines(byName)...) {
		if len(ids)+2*len(line) > 20 || slices.ContainsFunc(line, func(id string) bool { return used[rawByID[id].Name] }) {
			continue
		}
		for _, id := range line {
			used[rawByID[id].Name] = true
			ids = append(ids, id, id)
		}
	}
	return ids
}

func conditionLines(kind string, byName map[string][]rawCard) [][]string {
	var out [][]string
	for _, name := range slices.Sorted(maps.Keys(byName)) {
		for _, rc := range byName[name] {
			text := cardText(rc)
			if rc.CardType == kind && textWorks(rc) &&
				(strings.Contains(text, "Burned") || strings.Contains(text, "Asleep") || strings.Contains(text, "Checkup")) {
				if line := lineIDs(rc, byName); line != nil {
					out = append(out, line)
				}
			}
		}
	}
	return out
}

// basicLines is filler for a deck the condition cards don't fill.
func basicLines(byName map[string][]rawCard) [][]string {
	var out [][]string
	for _, name := range slices.Sorted(maps.Keys(byName)) {
		if rc := byName[name][0]; rc.Stage == "Basic" && rc.ExKind == "regular" && textWorks(rc) {
			out = append(out, []string{rc.ID})
		}
	}
	return out
}

func cardText(rc rawCard) string {
	text := ""
	for _, a := range rc.Attacks {
		text += a.Effect + "\n"
	}
	if rc.Ability != nil {
		text += rc.Ability.Effect
	}
	return text
}

// lineIDs is the card with every stage below it, or nil if one is missing.
func lineIDs(rc rawCard, byName map[string][]rawCard) []string {
	if rc.EvolvesFrom == "" {
		return []string{rc.ID}
	}
	if len(byName[rc.EvolvesFrom]) == 0 {
		return nil
	}
	below := lineIDs(byName[rc.EvolvesFrom][0], byName)
	if below == nil {
		return nil
	}
	return append(below, rc.ID)
}

type flipCount struct {
	skipped, shown, healed int
	same                   map[string]int // shown flips that made no difference, by what flipped
}

func (c *flipCount) checkGame(t *testing.T, seed int) {
	t.Helper()
	for i, act := range game.Actions {
		if len(act.Flips) == 0 && !strings.Contains(strings.Join(act.Result, "\n"), " took ") {
			continue // no flip shown, and no Poison or Burn that could hide one
		}
		checks, err := game.CheckFlips(i)
		if err != nil {
			t.Fatalf("seed %d move %d: %v", seed, i, err)
		}
		for _, f := range checks {
			c.add(t, seed, act, f)
		}
	}
}

func (c *flipCount) add(t *testing.T, seed int, act engine.Action, f engine.FlipCheck) {
	t.Helper()
	if f.Healed && f.Matters {
		c.healed++
	}
	switch {
	case f.Skipped && f.Matters:
		c.skipped++
		t.Errorf("seed %d: skipped a flip that matters: %s", seed, strings.Join(act.Result, " | "))
	case f.Skipped:
		c.skipped++
	default:
		c.shown++
		if !f.Matters && act.Kind == engine.ActEndTurn { // only the Checkup flips here
			t.Errorf("seed %d: showed a pointless flip: %s", seed, strings.Join(act.Result, " | "))
		}
		if !f.Matters {
			c.same[strings.Join(act.Result, " | ")]++
		}
	}
}

func (c *flipCount) sameLines() []string {
	var out []string
	for what, n := range c.same {
		out = append(out, strconv.Itoa(n)+"x no difference: "+what)
	}
	sort.Strings(out)
	return out
}

func envInt(name string, fallback int) int {
	if n, err := strconv.Atoi(os.Getenv(name)); err == nil {
		return n
	}
	return fallback
}
