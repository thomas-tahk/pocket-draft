package main

import (
	"slices"
	"testing"

	"github.com/thomas-tahk/pocket-draft/engine"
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
	f := loadGauntlet(t)
	foe := f.Opponents[0] // Grass deck: pin other types so the default can't pass
	energy := []string{"Water", "Fire"}
	seed := uint64(7)
	if _, err := startGame(newReq{You: f.Starters[0].Cards, Seed: &seed, Bot: foe.Cards, BotEnergy: energy}); err != nil {
		t.Fatal(err)
	}
	want, _ := energyChoice(energy)
	if got := game.S.Players[1].EnergyTypes; !slices.Equal(got, want) {
		t.Errorf("bot energy = %v, want %v", got, want)
	}
	finishWithBot(t)
	rec := toRecordView(game)
	if !slices.Equal(rec.Bot, foe.Cards) {
		t.Errorf("record bot deck = %v, want %v", rec.Bot, foe.Cards)
	}
	if !slices.Equal(rec.BotEnergy, energy) {
		t.Errorf("record bot energy = %v, want %v", rec.BotEnergy, energy)
	}
}

func TestStartGameWithoutBotEnergyKeepsTheDefault(t *testing.T) {
	useRealCards(t)
	f := loadGauntlet(t)
	foe := f.Opponents[3]
	if _, err := startGame(newReq{You: f.Starters[0].Cards, Bot: foe.Cards}); err != nil {
		t.Fatal(err)
	}
	cards, _ := deckFromIDs(foe.Cards)
	if got, want := game.S.Players[1].EnergyTypes, engine.DefaultEnergyTypes(cards); !slices.Equal(got, want) {
		t.Errorf("bot energy = %v, want default %v", got, want)
	}
}

func TestStartGameRejectsIllegalPinnedBotDeck(t *testing.T) {
	useRealCards(t)
	f := loadGauntlet(t)
	you, good := f.Starters[0].Cards, f.Opponents[0].Cards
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
