package main

import (
	"slices"
	"testing"

	"github.com/thomas-tahk/pocket-draft/engine"
)

// Fixed lists, so these tests do not move when the Gauntlet decks are retuned.
var (
	pinnedYouDeck  = []string{"A1-001", "A1-001", "A1-002", "A1-002", "A1-011", "A1-011", "A1-012", "A1-012", "A1-018", "A1-018", "A1-019", "A1-019", "A1-014", "A1-014", "A2b-111", "A2b-111", "P-A-007", "P-A-007", "P-A-001", "P-A-001"}
	pinnedGrassBot = []string{"A1-008", "A1-008", "A1-009", "A1-009", "A1-010", "A1-025", "A1-025", "A1-016", "A1-016", "A1-014", "A1-014", "A1-015", "A1-021", "A1-021", "A1-027", "A1-027", "A2b-111", "A2b-111", "P-A-001", "P-A-001"}
	pinnedFightBot = []string{"A1-143", "A1-143", "A1-144", "A1-144", "A1-146", "A1-146", "A1-156", "A1-156", "A1-157", "A1-157", "A1-155", "A1-155", "A1-224", "A1-224", "A1-223", "A1-223", "P-A-007", "P-A-007", "A2b-111", "A2b-111"}
)

func finishWithBot(t *testing.T) {
	t.Helper()
	for step := 0; step < botGameSteps && game.S.Phase != engine.PhaseOver; step++ {
		ev, ok := botChoice(game)
		if !ok || game.Submit(ev) != nil {
			t.Fatalf("bot stuck at step %d", step)
		}
	}
}

// A pinned bot deck and its Energy Zone take effect and land in the record.
func TestStartGamePinsBotDeckAndEnergy(t *testing.T) {
	useRealCards(t)
	foe := pinnedGrassBot // Grass deck: pin other types so the default can't pass
	energy := []string{"Water", "Fire"}
	seed := uint64(7)
	if _, err := startGame(newReq{You: pinnedYouDeck, Seed: &seed, Bot: foe, BotEnergy: energy}); err != nil {
		t.Fatal(err)
	}
	want, _ := energyChoice(energy)
	if got := game.S.Players[1].EnergyTypes; !slices.Equal(got, want) {
		t.Errorf("bot energy = %v, want %v", got, want)
	}
	finishWithBot(t)
	rec := toRecordView(game)
	if !slices.Equal(rec.Bot, foe) {
		t.Errorf("record bot deck = %v, want %v", rec.Bot, foe)
	}
	if !slices.Equal(rec.BotEnergy, energy) {
		t.Errorf("record bot energy = %v, want %v", rec.BotEnergy, energy)
	}
}

func TestStartGameWithoutBotEnergyKeepsTheDefault(t *testing.T) {
	useRealCards(t)
	foe := pinnedFightBot
	if _, err := startGame(newReq{You: pinnedYouDeck, Bot: foe}); err != nil {
		t.Fatal(err)
	}
	cards, _ := deckFromIDs(foe)
	if got, want := game.S.Players[1].EnergyTypes, engine.DefaultEnergyTypes(cards); !slices.Equal(got, want) {
		t.Errorf("bot energy = %v, want default %v", got, want)
	}
}

func TestStartGameRejectsIllegalPinnedBotDeck(t *testing.T) {
	useRealCards(t)
	you, good := pinnedYouDeck, pinnedGrassBot
	threeCopies := slices.Clone(good)
	for i := 1; i <= 3; i++ {
		threeCopies[len(threeCopies)-i] = good[0]
	}
	cases := map[string][]string{"19 cards": good[:19], "3 copies": threeCopies}
	for name, bot := range cases {
		if _, err := startGame(newReq{You: you, Bot: bot}); err == nil {
			t.Errorf("%s: pinned bot deck accepted", name)
		}
	}
	if _, err := startGame(newReq{You: you, Bot: good, BotEnergy: []string{"Nope"}}); err == nil {
		t.Error("bad bot energy accepted")
	}
}
