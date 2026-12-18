package main

import (
	"encoding/json"
	"os"
	"strconv"
	"testing"

	"github.com/thomas-tahk/pocket-draft/engine"
)

const gauntletDecksPath = "../src/gauntlet/decks.json"

type gauntletDeck struct {
	ID     string   `json:"id"`
	Name   string   `json:"name"`
	Tier   string   `json:"tier"`
	Energy []string `json:"energy"`
	Cards  []string `json:"cards"`
}

type gauntletFile struct {
	Starters  []gauntletDeck `json:"starters"`
	Opponents []gauntletDeck `json:"opponents"`
}

func (f gauntletFile) all() []gauntletDeck {
	return append(append([]gauntletDeck{}, f.Starters...), f.Opponents...)
}

// withExtra adds the decks of a fixture file (same shape as decks.json).
func (f gauntletFile) withExtra(t *testing.T, path string) gauntletFile {
	t.Helper()
	b, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	var x gauntletFile
	if err := json.Unmarshal(b, &x); err != nil {
		t.Fatalf("%s: %v", path, err)
	}
	f.Starters = append(append([]gauntletDeck{}, f.Starters...), x.Starters...)
	f.Opponents = append(append([]gauntletDeck{}, f.Opponents...), x.Opponents...)
	return f
}

func loadGauntlet(t *testing.T) gauntletFile {
	t.Helper()
	b, err := os.ReadFile(gauntletDecksPath)
	if err != nil {
		t.Fatal(err)
	}
	var f gauntletFile
	if err := json.Unmarshal(b, &f); err != nil {
		t.Fatal(err)
	}
	return f
}

// gauntletDeckProblem is why a deck is not a legal 20 the engine plays, or "".
func gauntletDeckProblem(d gauntletDeck) string {
	if _, err := deckFromIDs(d.Cards); err != nil {
		return err.Error() // 20 cards, 2-copy rule, a Basic, known ids
	}
	for _, id := range d.Cards {
		// deckFromIDs swaps in a placeholder for unbuilt text; a Gauntlet deck must not.
		if !textWorks(rawByID[id]) {
			return "card text not built: " + id + " " + rawByID[id].Name
		}
	}
	if _, err := energyChoice(d.Energy); err != nil || len(d.Energy) == 0 {
		return "bad Energy Zone"
	}
	return ""
}

func TestGauntletDecksAreLegal(t *testing.T) {
	useRealCards(t)
	f := loadGauntlet(t)
	if len(f.Starters) != 3 {
		t.Errorf("want 3 starters, got %d", len(f.Starters))
	}
	tiers := map[string]int{}
	for _, o := range f.Opponents {
		tiers[o.Tier]++
	}
	for _, tier := range []string{"t1", "leader", "t2", "champion"} {
		if tiers[tier] == 0 {
			t.Errorf("no opponent in tier %q", tier)
		}
	}
	seen := map[string]bool{}
	for _, d := range f.all() {
		if seen[d.ID] {
			t.Errorf("duplicate deck id %q", d.ID)
		}
		seen[d.ID] = true
		if p := gauntletDeckProblem(d); p != "" {
			t.Errorf("deck %q: %s", d.ID, p)
		}
	}
	for _, d := range (gauntletFile{}).withExtra(t, "testdata/gauntlet-upgraded.json").all() {
		if seen[d.ID] {
			t.Errorf("fixture id %q clashes with decks.json", d.ID)
		}
		if p := gauntletDeckProblem(d); p != "" {
			t.Errorf("fixture %q: %s", d.ID, p)
		}
	}
}

// Every deck plays to an end against every opponent: no game may get stuck
// (the bot has no move, or the engine rejects the one it picked). A stuck game
// is a deck the engine cannot play, not a tie.
func TestGauntletDecksPlay(t *testing.T) {
	useRealCards(t)
	f := loadGauntlet(t)
	for _, d := range f.all() {
		for _, foe := range f.Opponents {
			for seed := uint64(1); seed <= 3; seed++ {
				if _, end := gauntletGame(t, d, foe, seed); end == endStuck {
					t.Errorf("%s vs %s seed %d: game got stuck", d.ID, foe.ID, seed)
				}
			}
		}
	}
}

// gameEnd is how a gauntletGame finished.
type gameEnd int

const (
	endDecided gameEnd = iota // a seat won
	endTie                    // the game ended with no winner
	endStuck                  // no bot move, a rejected move, or ran out of steps
)

// gauntletGame plays a (seat 0) against b (seat 1) with the bot on both seats.
// It returns the winning seat (-1 unless endDecided) and how the game ended.
func gauntletGame(t *testing.T, a, b gauntletDeck, seed uint64) (int, gameEnd) {
	t.Helper()
	var decks [2]engine.Deck
	for i, d := range []gauntletDeck{a, b} {
		cards, err := deckFromIDs(d.Cards)
		if err != nil {
			t.Fatalf("%s: %v", d.ID, err)
		}
		energy, err := energyChoice(d.Energy)
		if err != nil {
			t.Fatalf("%s: %v", d.ID, err)
		}
		decks[i] = engine.Deck{Cards: cards, Energy: energy}
	}
	game = engine.NewGameFromDecks(seed, decks)
	for step := 0; step < botGameSteps && game.S.Phase != engine.PhaseOver; step++ {
		ev, ok := botChoice(game)
		if !ok || game.Submit(ev) != nil {
			return -1, endStuck
		}
	}
	switch {
	case game.S.Phase != engine.PhaseOver:
		return -1, endStuck
	case game.S.Winner < 0:
		return -1, endTie
	}
	return game.S.Winner, endDecided
}

func envOr(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func findGauntletDeck(t *testing.T, f gauntletFile, id string) gauntletDeck {
	t.Helper()
	for _, d := range f.all() {
		if d.ID == id {
			return d
		}
	}
	t.Fatalf("no deck with id %q", id)
	return gauntletDeck{}
}

// TestGauntletSim prints deck A's win rate against deck B over N seeds, bot on
// both seats. A takes seat 0 on even seeds and seat 1 on odd, so going first
// does not skew it. PD_SIM=1 PD_SIM_A=<id> PD_SIM_B=<id|all> PD_SIM_N=200.
// A and B may be any starter or opponent id; "all" is every opponent.
// Each deck's own `energy` list sets its Energy Zone. PD_SIM_EXTRA=<file.json>
// adds the decks of a fixture in decks.json's shape (ids must not clash).
func TestGauntletSim(t *testing.T) {
	if os.Getenv("PD_SIM") != "1" {
		t.Skip("set PD_SIM=1 to run the Gauntlet sim")
	}
	useRealCards(t)
	f := loadGauntlet(t)
	if extra := os.Getenv("PD_SIM_EXTRA"); extra != "" {
		f = f.withExtra(t, extra)
	}
	n, err := strconv.Atoi(envOr("PD_SIM_N", "200"))
	if err != nil || n < 1 {
		t.Fatalf("bad PD_SIM_N")
	}
	a := findGauntletDeck(t, f, envOr("PD_SIM_A", "grass"))
	foes := f.Opponents
	if b := envOr("PD_SIM_B", f.Opponents[0].ID); b != "all" {
		foes = []gauntletDeck{findGauntletDeck(t, f, b)}
	}
	for _, b := range foes {
		r := gauntletSeries(t, a, b, n)
		t.Logf("%-18s vs %-18s n=%d  win %5.1f%%  (W %d L %d T %d stuck %d)", a.ID, b.ID, n, 100*float64(r.wins)/float64(n), r.wins, r.losses, r.ties, r.stuck)
	}
}

type seriesResult struct{ wins, losses, ties, stuck int }

func gauntletSeries(t *testing.T, a, b gauntletDeck, n int) (r seriesResult) {
	t.Helper()
	for seed := uint64(1); seed <= uint64(n); seed++ {
		seatA := int(seed % 2)
		first, second := a, b
		if seatA == 1 {
			first, second = b, a
		}
		w, end := gauntletGame(t, first, second, seed)
		switch {
		case end == endStuck:
			r.stuck++
		case end == endTie:
			r.ties++
		case w == seatA:
			r.wins++
		default:
			r.losses++
		}
	}
	return
}
