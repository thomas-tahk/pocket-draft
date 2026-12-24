package main

// This file is the data bridge: it loads the real Pocket card data the draft
// tool already scrapes (public/data/cards.json) and converts the cards we use
// into the engine's presentation-free Card model. Effects are deferred (ADR-0002):
// only the fields the engine actually runs — stats, type, weakness, retreat, EX,
// and base-damage attacks — are carried over. An attack's "+"/"x" suffix and its
// effect text are dropped for now, so cards play at base-damage fidelity.
//
// Card art (image URLs) is kept out of the engine and stashed here in cardImages,
// so the view layer can show real card pictures without the engine ever learning
// about presentation.

import (
	"encoding/json"
	"fmt"
	"os"
	"regexp"
	"strconv"
	"strings"

	"github.com/thomas-tahk/pocket-draft/engine"
)

// cardsPath is relative to the server's working directory. Run the server with
// `cd server && go run .` so this resolves to the repo's scraped card data.
const cardsPath = "../public/data/cards.json"

type rawAttack struct {
	Cost   string `json:"cost"`
	Name   string `json:"name"`
	Damage string `json:"damage"`
	Effect string `json:"effect"`
}

type rawAbility struct {
	Name   string `json:"name"`
	Effect string `json:"effect"`
}

type rawCard struct {
	ID          string      `json:"id"`
	SetID       string      `json:"setId"`
	Name        string      `json:"name"`
	Rarity      string      `json:"rarity"`
	CardType    string      `json:"cardType"`
	TrainerKind string      `json:"trainerKind"`
	Stage       string      `json:"stage"`
	EvolvesFrom string      `json:"evolvesFrom"`
	HP          int         `json:"hp"`
	ExKind      string      `json:"exKind"`
	Weakness    string      `json:"weakness"`
	Retreat     int         `json:"retreat"`
	Attacks     []rawAttack `json:"attacks"`
	Ability     *rawAbility `json:"ability"`
	TrainerText string      `json:"trainerText"`
	ImageThumb  string      `json:"imageThumb"`
}

// rawByID indexes the scraped cards by ID; cardImages maps card ID -> thumbnail
// URL for the view layer. Both are populated by loadCards.
var (
	rawByID    = map[string]rawCard{}
	cardImages = map[string]string{}
)

// loadCards reads the scraped card JSON into rawByID and cardImages. Called once
// at startup.
func loadCards(path string) error {
	b, err := os.ReadFile(path)
	if err != nil {
		return fmt.Errorf("read %s: %w (run the server from the server/ directory)", path, err)
	}
	return loadCardsFromJSON(b)
}

// loadCardsFromJSON populates rawByID and cardImages from scraped card JSON.
// The WebAssembly build has no filesystem, so it hands the bytes in directly.
func loadCardsFromJSON(b []byte) error {
	var raws []rawCard
	if err := json.Unmarshal(b, &raws); err != nil {
		return fmt.Errorf("parse cards: %w", err)
	}
	for _, rc := range raws {
		rawByID[rc.ID] = rc
		cardImages[rc.ID] = rc.ImageThumb
	}
	return nil
}

// energyByLetter maps Limitless attack-cost letters to engine energies.
var energyByLetter = map[rune]engine.Energy{
	'G': engine.Grass, 'R': engine.Fire, 'W': engine.Water, 'L': engine.Lightning,
	'P': engine.Psychic, 'F': engine.Fighting, 'D': engine.Darkness, 'M': engine.Metal,
	'C': engine.Colorless,
}

// energyByName maps a type/weakness name to an engine energy. Ok is false for
// names the engine does not model (e.g. Dragon, or an empty weakness).
func energyByName(name string) (engine.Energy, bool) {
	switch name {
	case "Grass":
		return engine.Grass, true
	case "Fire":
		return engine.Fire, true
	case "Water":
		return engine.Water, true
	case "Lightning":
		return engine.Lightning, true
	case "Psychic":
		return engine.Psychic, true
	case "Fighting":
		return engine.Fighting, true
	case "Darkness":
		return engine.Darkness, true
	case "Metal":
		return engine.Metal, true
	case "Colorless":
		return engine.Colorless, true
	case "Dragon":
		return engine.Dragon, true
	}
	return engine.NoEnergy, false
}

// parseCost turns a cost string like "RCC" into engine energies. Non-letter
// characters (e.g. the "0" used for a free attack) are skipped.
func parseCost(s string) []engine.Energy {
	var cost []engine.Energy
	for _, ch := range s {
		if e, ok := energyByLetter[ch]; ok {
			cost = append(cost, e)
		}
	}
	return cost
}

// parseDamage reads the leading integer of a damage string, dropping any "+"/"x"
// suffix (whose meaning lives in the deferred effect text). "" -> 0.
func parseDamage(s string) int {
	n := 0
	for _, ch := range s {
		if ch < '0' || ch > '9' {
			break
		}
		n = n*10 + int(ch-'0')
	}
	return n
}

func stageFromName(s string) engine.Stage {
	switch s {
	case "Stage 1":
		return engine.Stage1
	case "Stage 2":
		return engine.Stage2
	default:
		return engine.Basic
	}
}

// effectsByID attaches the effect-engine slice 1 verbs (docs/superpowers/specs/
// 2026-07-13-effect-engine-slice-1-design.md) to specific printings, keyed by
// attack name so a multi-attack card's other attacks are untouched. Effects
// are authored here as data, not parsed from the scraped effect text — only
// these 5 cards' printed attacks carry a real effect; every other card still
// plays at base-damage fidelity per ADR-0002.
var effectsByID = map[string]map[string][]engine.EffectOp{
	"B3a-038": {"Quick Attack": {engine.FlipForBonus{Bonus: 20}}},                      // Sneasel
	"B3b-006": {"Double Spin": {engine.DamagePerHeads{Coins: 2, Per: 20}}},             // Petilil
	"B2b-010": {"Singe": {engine.ApplyStatus{Status: engine.Burn}}},                    // Ponyta
	"B3b-104": {"Psychic": {engine.DamagePerEnergy{Per: 30, Where: engine.OppActive}}}, // Indeedee ex
	"B3b-054": {"Hungrily Draw": {engine.DrawCards{N: 1}}},                             // Munchlax
}

// sameEffectAs maps a printing to one in effectsByID that is identical in name,
// HP, attacks, Ability and the rest (TestNoUnbuiltPrintingMatchesABuiltOne).
var sameEffectAs = map[string]string{
	"B1-121": "B3b-104", "B1-260": "B3b-104", "B1-278": "B3b-104", "B4b-116": "B3b-104", // Indeedee ex
	"B2b-093": "B2b-010",                                             // Ponyta
	"B3b-105": "B3b-054", "B4b-188": "B3b-054", "B4b-358": "B3b-054", // Munchlax
}

func init() {
	for id, built := range sameEffectAs {
		effectsByID[id] = effectsByID[built]
	}
}

// trainerEffects maps a Trainer's printed wording (trainerText, exactly as
// scraped) to the effect ops that play it — one entry per distinct wording, so
// every printing with that wording plays it. A Trainer whose wording isn't
// here loads but can't be played. To add a text, see the steps at the top of
// engine/trainer.go.
var trainerEffects = map[string][]engine.EffectOp{
	"Draw 2 cards.": {engine.DrawCards{N: 2}}, // Professor's Research
	"Put 1 random Basic Pokemon from your deck into your hand.":                                                 {engine.SearchDeck{Match: engine.Card.IsBasicPokemon}}, // Poké Ball
	"Discard a Pokémon Tool card from a Pokémon (yours or your opponent's), or discard a Stadium card in play.": {engine.DiscardToolOrStadium{}},                        // Field Blower
}

// trainerPassives maps a Tool's or Stadium's exact printed text to its
// always-on rule changes (engine/passive.go). A Tool's passives should apply
// only to the Pokémon it is attached to: When compares Source and Target.
var trainerPassives = map[string][]engine.Passive{}

// trainerBuilt maps a Tool's or Stadium's exact printed text to a function that
// fills in the rest of its card: triggers, Stadium use, lent attacks, or
// passives together with them (texts_3_13.go).
var trainerBuilt = map[string]func(*engine.Card){}

// abilityTexts maps an Ability's printed wording (ability.effect, exactly as
// scraped) to the engine Ability that plays it — one entry per distinct
// wording, so every printing with that wording gets it. Name is filled from
// the card. Text batches register their wordings from an init() in their own
// server/texts_<plan-id>.go. A Pokémon whose Ability wording isn't here
// loads without it and isn't offered in the draft (textWorks).
var abilityTexts = map[string]engine.Ability{}

// abilityOf is the engine Ability for a scraped card, or nil.
func abilityOf(rc rawCard) *engine.Ability {
	if rc.Ability == nil {
		return nil
	}
	a, ok := abilityTexts[rc.Ability.Effect]
	if !ok {
		return nil
	}
	a.Name = rc.Ability.Name
	return &a
}

// trainerKind is the engine kind of a scraped Trainer. The scrape names Items
// and Supporters; Tools and Stadiums come through with no kind, and a Tool's
// text always speaks of "the Pokémon this card is attached to".
func trainerKind(rc rawCard) engine.CardKind {
	switch {
	case rc.TrainerKind == "Supporter":
		return engine.KindSupporter
	case rc.TrainerKind == "Item":
		return engine.KindItem
	case strings.Contains(rc.TrainerText, "this card is attached to"):
		return engine.KindTool
	}
	return engine.KindStadium
}

// fossilText is how every Fossil's text begins; the number is its HP.
var fossilText = regexp.MustCompile(`^Play this card as if it were a (\d+)-HP Basic \[C\] Pokémon\.`)

func toTrainerCard(rc rawCard) engine.Card {
	if m := fossilText.FindStringSubmatch(rc.TrainerText); m != nil {
		hp, _ := strconv.Atoi(m[1])
		return engine.Card{ID: rc.ID, Name: rc.Name, Kind: engine.KindItem, Fossil: true,
			HP: hp, Type: engine.Colorless, Weakness: engine.NoEnergy}
	}
	c := engine.Card{
		ID:       rc.ID,
		Name:     rc.Name,
		Kind:     trainerKind(rc),
		Trainer:  trainerEffects[rc.TrainerText],
		Passive:  trainerPassives[rc.TrainerText],
		Weakness: engine.NoEnergy,
	}
	if build := trainerBuilt[rc.TrainerText]; build != nil {
		build(&c)
	}
	return c
}

// toEngineCard converts a scraped card into the engine's Card. It errors only if
// the Pokémon's type is one the engine does not model (Dragon), which keeps
// unsupported cards out of a deck rather than silently mistyping them.
func toEngineCard(rc rawCard) (engine.Card, error) {
	if rc.CardType == "Trainer" {
		return toTrainerCard(rc), nil
	}
	typ, ok := energyByName(rc.CardType)
	if !ok {
		return engine.Card{}, fmt.Errorf("card %s (%s): unsupported type %q", rc.ID, rc.Name, rc.CardType)
	}
	weak, _ := energyByName(rc.Weakness) // unknown/empty weakness -> NoEnergy

	attacks := make([]engine.Attack, 0, len(rc.Attacks))
	for _, a := range rc.Attacks {
		attacks = append(attacks, engine.Attack{
			Name:   a.Name,
			Cost:   parseCost(a.Cost),
			Damage: parseDamage(a.Damage),
			Effect: effectsByID[rc.ID][a.Name],
		})
	}

	return engine.Card{
		ID:          rc.ID,
		Name:        rc.Name,
		Stage:       stageFromName(rc.Stage),
		EvolvesFrom: rc.EvolvesFrom,
		HP:          rc.HP,
		Type:        typ,
		Attacks:     attacks,
		Weakness:    weak,
		RetreatCost: rc.Retreat,
		IsEX:        rc.ExKind != "regular",
		IsMegaEX:    rc.ExKind == "mega-ex",
		Ability:     abilityOf(rc),
	}, nil
}

// deckEntry is a curated card plus how many copies to include.
type deckEntry struct {
	id    string
	count int
}

// fireDeckList is player 1's curated stand-in deck for the demo matchup (no
// "you" deck supplied) — single-type Basics with a base-damage attack so the
// Energy Zone always feeds a cost and auto-play reliably reaches a winner.
// Player 1's flow is unchanged by issue #9; only the opponent's deck (player 2,
// see draftBotDeck) stopped being a curated preset.
var fireDeckList = []deckEntry{
	{"B2a-126", 6}, // Entei ex   — Blazing Beatdown [RR] 60
	{"A4b-069", 7}, // Torkoal    — Flamethrower [RR] 70
	{"A4b-076", 7}, // Heatran    — Ragin' Mad Strike [RR] 40
}

// buildDeck expands a curated list into engine cards, erroring if a card ID is
// missing from the loaded data or cannot be modeled.
func buildDeck(list []deckEntry) ([]engine.Card, error) {
	var deck []engine.Card
	for _, e := range list {
		rc, ok := rawByID[e.id]
		if !ok {
			return nil, fmt.Errorf("curated card %s not found in %s", e.id, cardsPath)
		}
		card, err := toEngineCard(rc)
		if err != nil {
			return nil, err
		}
		for i := 0; i < e.count; i++ {
			deck = append(deck, card)
		}
	}
	return deck, nil
}

// placeholderCard stands in for a drafted card the engine can't model: it stays
// in the deck and does nothing when played (owner 2026-11-08, issue #18). It
// keeps the real card's id so deck accounting matches, but none of its art.
func placeholderCard(rc rawCard) engine.Card {
	return engine.Card{ID: rc.ID, Name: placeholderName, Kind: engine.KindItem,
		Trainer: []engine.EffectOp{}, Weakness: engine.NoEnergy, Placeholder: true}
}

const placeholderName = "Splash!"

// deckFromIDs expands a list of card IDs into engine cards. The input must be a
// format-legal 20 (at most 2 copies of any card by name, at least one Basic
// Pokémon) of working cards: a card whose text the engine can't play yet
// (textWorks) is never dropped: it stays as a do-nothing placeholder card, so
// every game is played with all 20 (owner 2026-11-08, issue #18). Card access is unrestricted — only the
// format is checked.
func deckFromIDs(ids []string) ([]engine.Card, error) {
	if len(ids) != 20 {
		return nil, fmt.Errorf("deck must be exactly 20 cards, got %d", len(ids))
	}
	deck := make([]engine.Card, 0, 20)
	countByName := map[string]int{}
	basics := 0
	for _, id := range ids {
		rc, ok := rawByID[id]
		if !ok {
			return nil, fmt.Errorf("unknown card id %q", id)
		}
		card, err := toEngineCard(rc)
		if err != nil || !textWorks(rc) {
			card = placeholderCard(rc)
		}
		countByName[rc.Name]++
		if countByName[rc.Name] > 2 {
			return nil, fmt.Errorf("at most 2 copies of %q allowed", rc.Name)
		}
		if card.IsBasicPokemon() {
			basics++
		}
		deck = append(deck, card)
	}
	if basics == 0 {
		return nil, fmt.Errorf("deck needs at least 1 Basic Pokémon")
	}
	return deck, nil
}

// fireDeckPreset builds player 1's curated demo stand-in from loaded card data.
func fireDeckPreset() ([]engine.Card, error) {
	return buildDeck(fireDeckList)
}
