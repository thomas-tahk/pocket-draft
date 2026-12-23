package main

// This file is the "view" layer: it translates the engine's internal game state
// into plain, JSON-friendly structs the browser can render. The engine never
// learns about JSON or presentation — that separation is the whole point
// (ADR-0004: the client renders state, it does not own rules).

import "github.com/thomas-tahk/pocket-draft/engine"

type attackView struct {
	Name   string   `json:"name"`
	Cost   []string `json:"cost"`
	Damage int      `json:"damage"`
	Effect string   `json:"effect,omitempty"` // the printed text
	// Printed is the damage as printed, "40+" or "30×"; "" for none.
	Printed string `json:"printed,omitempty"`
}

type abilityView struct {
	Name   string `json:"name"`
	Effect string `json:"effect"` // the printed text
}

type cardView struct {
	ID          string       `json:"id"`
	Name        string       `json:"name"`
	Image       string       `json:"image,omitempty"`
	Kind        string       `json:"kind"`  // "pokemon", "item", "supporter", "tool" or "stadium"
	Stage       string       `json:"stage"` // "" on a Trainer
	HP          int          `json:"hp"`
	Type        string       `json:"type"`
	IsEX        bool         `json:"isEx"`
	EvolvesFrom string       `json:"evolvesFrom,omitempty"`
	RetreatCost int          `json:"retreatCost"`
	Weakness    string       `json:"weakness,omitempty"`
	Attacks     []attackView `json:"attacks"`
	Ability     *abilityView `json:"ability,omitempty"`
	Placeholder bool         `json:"placeholder,omitempty"` // stands in for a card the engine can't play
}

type inPlayView struct {
	ID          int            `json:"id"` // tells two copies of a card apart (engine.InPlay.ID)
	Card        cardView       `json:"card"`
	Damage      int            `json:"damage"`
	RemainingHP int            `json:"remainingHp"`
	Energy      map[string]int `json:"energy"`
	TotalEnergy int            `json:"totalEnergy"`
	Poisoned    bool           `json:"poisoned"`
	Burned      bool           `json:"burned"`
	Asleep      bool           `json:"asleep"`
	Paralyzed   bool           `json:"paralyzed"`
	// ParalyzedEndsThisTurn: it wears off at the Checkup ending this turn, not a turn later.
	ParalyzedEndsThisTurn bool      `json:"paralyzedEndsThisTurn"`
	Confused              bool      `json:"confused"`
	Tool                  *cardView `json:"tool,omitempty"`     // the attached Pokémon Tool
	FaceDown              bool      `json:"faceDown,omitempty"` // an opponent's setup pick: everything else is blank
}

type playerView struct {
	Hand         []cardView    `json:"hand"`
	HandCount    int           `json:"handCount"`
	Active       *inPlayView   `json:"active"`
	Bench        []*inPlayView `json:"bench"` // one entry per slot (left, behind, right); null is empty
	Points       int           `json:"points"`
	DeckCount    int           `json:"deckCount"`
	DiscardCount int           `json:"discardCount"`
	EnergyZone   string        `json:"energyZone"`  // this turn's energy (spec T4)
	EnergyNext   string        `json:"energyNext"`  // next turn's energy (spec T4)
	EnergyTypes  []string      `json:"energyTypes"` // the deck's Energy Zone types (spec S2)
	EnergyUsed   bool          `json:"energyUsed"`
	Retreated    bool          `json:"retreated"`
	Ready        bool          `json:"ready"` // pressed Ready at setup (spec S5)
	// LegalMoves is everything the viewer may do right now, each in the exact
	// shape POST /api/move accepts. Only filled on the viewer's own side.
	LegalMoves []moveReq `json:"legalMoves"`
	// HandBlocked maps each viewer hand card with no legal move to the reason;
	// EnergyBlocked is the reason the zone's energy can't be attached, or "".
	// The screen flashes these when such a card is picked up (spec F17).
	HandBlocked   map[string]string `json:"handBlocked"`
	EnergyBlocked string            `json:"energyBlocked"`

	DiscardedEnergy []string `json:"discardedEnergy"` // oldest first (spec T6)
}

type promptView struct {
	Player int    `json:"player"`
	Kind   string `json:"kind"`
	// Title and Labels describe a card's choice; only the chooser sees them,
	// since they may name hidden cards (Pokédex).
	Title  string   `json:"title,omitempty"`
	Labels []string `json:"labels,omitempty"`
}

type gameView struct {
	Players   [2]playerView `json:"players"`
	Active    int           `json:"active"`
	Turn      int           `json:"turn"`
	Phase     string        `json:"phase"`
	Pending   *promptView   `json:"pending"`
	Winner    int           `json:"winner"`
	Outcome   string        `json:"outcome"` // viewer's "win", "loss" or "tie"; "" until the game is over
	Reason    string        `json:"reason"`  // why it ended (spec F19); "" until it does
	Narration []string      `json:"narration"`
	Actions   []actionView  `json:"actions"`
	// OpeningFlip and FirstPlayer are the coin flip that decided who goes
	// first, for the setup screen (spec S4). Neither is hidden.
	OpeningFlip flipView `json:"openingFlip"`
	FirstPlayer int      `json:"firstPlayer"`
	// Stadium is the Stadium card in play, or null.
	Stadium *cardView `json:"stadium"`
	// Record is everything needed to replay this game exactly (ADR-0005).
	Record recordView `json:"record"`
}

// recordView is a game's replayable record: POST /api/new with {seed, you, bot}
// and then POST /api/move for each action, in order, reproduces it. You is empty
// when the game was dealt a drafted or preset deck rather than a requested one.
// Seed is a JSON number, so it is exact only below 2^53: the app picks its own.
type recordView struct {
	Seed uint64   `json:"seed"`
	You  []string `json:"you"`
	Bot  []string `json:"bot"`
	// BotEnergy is the bot's requested Energy Zone types; absent when defaulted.
	BotEnergy []string  `json:"botEnergy,omitempty"`
	Actions   []moveReq `json:"actions"`
}

// Only a finished game has a record in the view: mid-game it would carry the
// opponent's secret setup picks and deck.
func toRecordView(g *engine.Game) recordView {
	if g.S.Phase != engine.PhaseOver {
		return recordView{You: []string{}, Bot: []string{}, Actions: []moveReq{}}
	}
	return recordView{
		Seed:      g.Seed,
		You:       append([]string{}, gameDecks.you...),
		Bot:       append([]string{}, gameDecks.bot...),
		BotEnergy: append([]string(nil), gameDecks.botEnergy...),
		Actions:   toMoveReqs(g.Events),
	}
}

type flipView struct {
	Flipper int  `json:"flipper"`
	Heads   bool `json:"heads"`
}

type spotView struct {
	Player int `json:"player"`
	Pos    int `json:"pos"` // 0 is the Active, n is bench slot n-1; -1 is none
}

// actionView is one applied move for the opponent-turn playback and the
// history list (spec F14, F15).
type actionView struct {
	Player int        `json:"player"`
	Kind   string     `json:"kind"`
	Card   *cardView  `json:"card"` // null when the move used no card, or it is hidden
	Target spotView   `json:"target"`
	Result []string   `json:"result"`
	Flips  []coinView `json:"flips"`            // every coin the move flipped, in order (spec F11)
	Damage int        `json:"damage,omitempty"` // an attack's damage after Weakness
}

// coinView is one coin flip. Waits: the screen holds this coin until the
// flipper taps it; the rest of the effect's coins run on their own.
type coinView struct {
	Flipper int  `json:"flipper"`
	Heads   bool `json:"heads"`
	Waits   bool `json:"waits"`
}

func toCoinViews(flips []engine.CoinFlip) []coinView {
	out := make([]coinView, 0, len(flips))
	for _, f := range flips {
		out = append(out, coinView{f.Flipper, f.Heads, f.Waits})
	}
	return out
}

func stageName(s engine.Stage) string {
	switch s {
	case engine.Basic:
		return "Basic"
	case engine.Stage1:
		return "Stage 1"
	case engine.Stage2:
		return "Stage 2"
	}
	return "?"
}

func cardStage(c engine.Card) string {
	if c.IsTrainer() {
		return ""
	}
	return stageName(c.Stage)
}

func phaseName(p engine.Phase) string {
	switch p {
	case engine.PhaseSetup:
		return "setup"
	case engine.PhaseMain:
		return "main"
	case engine.PhaseOver:
		return "over"
	}
	return "?"
}

func outcomeName(o engine.Outcome) string {
	switch o {
	case engine.Win:
		return "win"
	case engine.Loss:
		return "loss"
	case engine.Tie:
		return "tie"
	}
	return ""
}

func reasonName(r engine.EndReason) string {
	switch r {
	case engine.ReasonPoints:
		return "points"
	case engine.ReasonNoPokemon:
		return "no_pokemon"
	case engine.ReasonConcede:
		return "concede"
	case engine.ReasonTurnCap:
		return "turn_cap"
	}
	return ""
}

func promptKindName(k engine.PromptKind) string {
	switch k {
	case engine.PromptNewActive:
		return "new_active"
	case engine.PromptRetreatEnergy:
		return "retreat_energy"
	case engine.PromptChoose:
		return "choose"
	}
	return "setup"
}

func energyLabel(e engine.Energy) string {
	if e == engine.NoEnergy {
		return ""
	}
	return e.String()
}

func energyLabels(es []engine.Energy) []string {
	out := make([]string, len(es))
	for i, e := range es {
		out[i] = e.String()
	}
	return out
}

// printedAttack is the card's attack with that name as printed.
func printedAttack(id, name string) rawAttack {
	for _, a := range rawByID[id].Attacks {
		if a.Name == name {
			return a
		}
	}
	return rawAttack{}
}

var kindNames = map[engine.CardKind]string{
	engine.KindPokemon: "pokemon", engine.KindItem: "item", engine.KindSupporter: "supporter",
	engine.KindTool: "tool", engine.KindStadium: "stadium",
}

func toCardView(c engine.Card) cardView {
	atks := make([]attackView, len(c.Attacks))
	for i, a := range c.Attacks {
		cost := make([]string, len(a.Cost))
		for j, e := range a.Cost {
			cost[j] = e.String()
		}
		raw := printedAttack(c.ID, a.Name)
		atks[i] = attackView{Name: a.Name, Cost: cost, Damage: a.Damage, Effect: raw.Effect, Printed: raw.Damage}
	}
	return cardView{
		ID:          c.ID,
		Name:        c.Name,
		Image:       cardImage(c),
		Kind:        kindNames[c.Kind],
		Stage:       cardStage(c),
		HP:          c.HP,
		Type:        c.Type.String(),
		IsEX:        c.IsEX,
		EvolvesFrom: c.EvolvesFrom,
		RetreatCost: c.RetreatCost,
		Weakness:    energyLabel(c.Weakness),
		Attacks:     atks,
		Ability:     abilityViewOf(c),
		Placeholder: c.Placeholder,
	}
}

// cardImage is the card's art; a placeholder has none (original art only).
func cardImage(c engine.Card) string {
	if c.Placeholder {
		return ""
	}
	return cardImages[c.ID]
}

// abilityViewOf is the Ability the card plays, with its printed text from the
// scrape; nil when it has none.
func abilityViewOf(c engine.Card) *abilityView {
	if c.Ability == nil {
		return nil
	}
	v := &abilityView{Name: c.Ability.Name}
	if raw := rawByID[c.ID].Ability; raw != nil {
		v.Effect = raw.Effect
	}
	return v
}

func toInPlayView(p *engine.InPlay) *inPlayView {
	if p == nil {
		return nil
	}
	energy := map[string]int{}
	total := 0
	for e, n := range p.Energy {
		if n > 0 {
			energy[e.String()] = n
			total += n
		}
	}
	return &inPlayView{
		ID:                    p.ID,
		Card:                  toCardView(p.Card),
		Damage:                p.Damage,
		RemainingHP:           p.Card.HP - p.Damage,
		Energy:                energy,
		TotalEnergy:           total,
		Poisoned:              p.Poisoned,
		Burned:                p.Burned,
		Asleep:                p.Has(engine.Asleep),
		Paralyzed:             p.Has(engine.Paralyzed),
		ParalyzedEndsThisTurn: p.ParalysisEndsThisTurn(),
		Confused:              p.Has(engine.Confused),
		Tool:                  optCardView(p.Tool),
	}
}

func optCardView(c *engine.Card) *cardView {
	if c == nil {
		return nil
	}
	v := toCardView(*c)
	return &v
}

// toPlayerView renders one player's side. Only the viewer's own hand is shown;
// for anyone else the hand is empty and only its size is reported. The deck is
// only ever a count, so its order never leaves the server.
func toPlayerView(p engine.Player, isViewer bool) playerView {
	hand := []cardView{}
	if isViewer {
		for _, c := range p.Hand {
			hand = append(hand, toCardView(c))
		}
	}
	bench := make([]*inPlayView, len(p.Bench))
	for i, m := range p.Bench {
		bench[i] = toInPlayView(m)
	}
	return playerView{
		Hand:         hand,
		HandCount:    len(p.Hand),
		Active:       toInPlayView(p.Active),
		Bench:        bench,
		Points:       p.Points,
		DeckCount:    len(p.Deck),
		DiscardCount: len(p.Discard),
		EnergyZone:   energyLabel(p.EnergyZone),
		EnergyNext:   energyLabel(p.EnergyNext),
		EnergyTypes:  energyLabels(p.EnergyTypes),
		EnergyUsed:   p.EnergyUsed,
		Retreated:    p.Retreated,

		DiscardedEnergy: energyLabels(p.DiscardedEnergy),
	}
}

// hideSetupPicks turns an opponent's placed Pokémon face down while setup is
// still running: their picks stay hidden until both players are Ready (spec
// S5), but how many are placed shows (owner 2026-10-19 (8)).
func hideSetupPicks(p *playerView) {
	p.Active = faceDown(p.Active)
	for i, m := range p.Bench {
		p.Bench[i] = faceDown(m)
	}
}

func faceDown(m *inPlayView) *inPlayView {
	if m == nil {
		return nil
	}
	return &inPlayView{FaceDown: true, Energy: map[string]int{}}
}

// humanSeat is the player the browser plays; the bot is the other seat.
const humanSeat = 0

// toGameView is the game as seen from viewer's seat. It is the one place hidden
// information is removed: anything the viewer may not see is stripped here.
func toGameView(g *engine.Game, viewer int) gameView {
	s := g.S
	var pending *promptView
	if s.Pending != nil {
		pending = &promptView{Player: s.Pending.Player, Kind: promptKindName(s.Pending.Kind)}
		if s.Pending.Player == viewer {
			pending.Title, pending.Labels = s.Pending.Title, s.Pending.Labels
		}
	}
	var players [2]playerView
	for i := range players {
		players[i] = toPlayerView(s.Players[i], viewer == i)
		liveStats(g, i, &players[i])
		players[i].Ready = s.Ready(i)
		if s.Phase == engine.PhaseSetup && viewer != i {
			hideSetupPicks(&players[i])
		}
	}
	players[viewer].LegalMoves = toMoveReqs(g.LegalMoves(viewer))
	players[1-viewer].LegalMoves = []moveReq{}
	players[viewer].HandBlocked, players[viewer].EnergyBlocked = blockedReasons(g, viewer)
	players[1-viewer].HandBlocked = map[string]string{}
	v := gameView{
		Players:   players,
		Active:    s.Active,
		Turn:      s.Turn,
		Phase:     phaseName(s.Phase),
		Pending:   pending,
		Winner:    s.Winner,
		Outcome:   outcomeName(s.Outcome(viewer)),
		Reason:    reasonName(s.Reason),
		Narration: g.Narration,
		Actions:   toActionViews(g, viewer),

		OpeningFlip: flipView{Flipper: s.OpeningFlip.Flipper, Heads: s.OpeningFlip.Heads},
		FirstPlayer: s.FirstPlayer,
		Stadium:     optCardView(s.Stadium),
		Record:      toRecordView(g),
	}
	hidePromotion(g, viewer, &v)
	return v
}

// blockedReasons is the engine's reason for each of p's hand cards with
// nowhere to go, and for the zone's energy ("" when it can be attached).
func blockedReasons(g *engine.Game, p int) (map[string]string, string) {
	hand := map[string]string{}
	for _, c := range g.S.Players[p].Hand {
		if err := g.WhyCantPlay(p, c.ID); err != nil {
			hand[c.ID] = err.Error()
		}
	}
	energy := ""
	if err := g.WhyCantAttach(p); err != nil {
		energy = err.Error()
	}
	return hand, energy
}

func toMoveReqs(evs []engine.Event) []moveReq {
	out := make([]moveReq, len(evs))
	for i, ev := range evs {
		out[i] = fromEvent(ev)
	}
	return out
}

// toActionViews renders the action log for viewer. Setup is placed in secret,
// so an opponent's setup pick shows only that they placed until the game has
// left setup (Turn is 0 until then).
func toActionViews(g *engine.Game, viewer int) []actionView {
	out := make([]actionView, 0, len(g.Actions))
	for _, a := range g.Actions {
		v := actionView{Player: a.Player, Kind: string(a.Kind), Target: spotView{a.Target.Player, a.Target.Pos}, Result: a.Result, Flips: toCoinViews(a.Flips), Damage: a.Damage}
		if v.Result == nil {
			v.Result = []string{}
		}
		if a.Card.ID != "" {
			c := toCardView(a.Card)
			v.Card = &c
		}
		if isSetupKind(a.Kind) && a.Player != viewer && g.S.Turn == 0 {
			v.Card, v.Result, v.Target = nil, []string{}, spotView{-1, -1}
		}
		out = append(out, v)
	}
	return out
}

func isSetupKind(k engine.ActionKind) bool {
	return k == engine.ActSetup || k == engine.ActSetupReturn || k == engine.ActSetupMove
}

// liveStats overlays what Tools and the Stadium change on player p's
// Pokémon: their HP and the attacks a Tool lends.
func liveStats(g *engine.Game, p int, pv *playerView) {
	pl := g.S.Players[p]
	overlay := func(v *inPlayView, m *engine.InPlay, pos int) {
		if v == nil || m == nil {
			return
		}
		v.Card.HP = g.MaxHP(p, pos)
		v.RemainingHP = v.Card.HP - m.Damage
		c := m.Card
		c.Attacks = m.Attacks()
		v.Card.Attacks = toCardView(c).Attacks
	}
	overlay(pv.Active, pl.Active, 0)
	for i, m := range pl.Bench {
		overlay(pv.Bench[i], m, i+1)
	}
}
