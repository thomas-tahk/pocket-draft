package engine

import (
	"errors"
	"fmt"
)

// The both-ways check behind skipped coin flips: replay a move once with each
// of its flips landing heads and once tails. A flip that leaves the same game
// either way was pointless, and nobody has to list such cases by hand. Only
// tests call this; a game being played has no probe.

// FlipCheck is one flip of a move, checked both ways.
type FlipCheck struct {
	Skipped bool // the game doesn't show this flip
	Matters bool // heads and tails lead to different games
}

// flipProbe watches a replayed move's flips, turning one of them over. With a
// probe set no flip is skipped, so a skipped one is played out too.
type flipProbe struct {
	turnOver int // which flip lands the other way; -1 for none
	skipped  []bool
}

func (p *flipProbe) see(heads, skipped bool) bool {
	n := len(p.skipped)
	p.skipped = append(p.skipped, skipped)
	return heads != (n == p.turnOver)
}

// CheckFlips checks every flip of move n of g both ways.
func (g *Game) CheckFlips(n int) ([]FlipCheck, error) {
	base, skipped, err := g.playMove(n, -1)
	if err != nil {
		return nil, err
	}
	out := make([]FlipCheck, len(skipped))
	for i := range out {
		other, _, err := g.playMove(n, i)
		if err != nil {
			return nil, err
		}
		out[i] = FlipCheck{Skipped: skipped[i], Matters: base != other}
	}
	return out, nil
}

// playMove replays g up to and including move n with one flip turned over, and
// returns what the game looks like then and which flips the move had.
func (g *Game) playMove(n, turnOver int) (string, []bool, error) {
	if n < 0 || n >= len(g.Events) {
		return "", nil, errors.New("no such move")
	}
	again := NewGameFromDecks(g.Seed, g.startDecks())
	again.S.Mode = g.S.Mode
	for _, ev := range g.Events[:n] {
		if err := again.Submit(ev); err != nil {
			return "", nil, err
		}
	}
	again.probe = &flipProbe{turnOver: turnOver}
	if err := again.Submit(g.Events[n]); err != nil {
		return "", nil, err
	}
	return again.fingerprint(), again.probe.skipped, nil
}

func (g *Game) startDecks() [2]Deck {
	var out [2]Deck
	for i := range out {
		out[i] = Deck{Cards: g.decks[i], Energy: g.S.Players[i].EnergyTypes}
	}
	return out
}

// fingerprint is everything about the game that can affect play, as text.
func (g *Game) fingerprint() string {
	s := g.S
	out := fmt.Sprintln(s.Active, s.Turn, s.Phase, s.Winner, s.Reason, s.StadiumOwner, s.resume, s.retreatTo, cardID(s.Stadium), monPrint(s.switchedOut))
	if p := s.Pending; p != nil {
		out += fmt.Sprintln(p.Player, p.Kind, p.Options, p.Title, p.Labels)
	}
	for _, t := range s.Timed {
		out += fmt.Sprintln(t.Card.ID, t.Owner, t.Until)
	}
	for i := range s.Players {
		out += playerPrint(&s.Players[i])
	}
	return out
}

func playerPrint(p *Player) string {
	out := fmt.Sprintln(cardIDs(p.Deck), cardIDs(p.Hand), cardIDs(p.Discard), p.DiscardedEnergy,
		p.Points, p.EnergyZone, p.EnergyNext, p.EnergyUsed, p.Retreated, p.SupporterUsed, p.StadiumUsed, p.StadiumUseTurn, p.nextHeads)
	for _, m := range append([]*InPlay{p.Active}, p.Bench[:]...) {
		out += monPrint(m)
	}
	return out
}

func monPrint(m *InPlay) string {
	if m == nil {
		return "empty\n"
	}
	return fmt.Sprintln(m.Card.ID, m.Damage, m.Energy, m.Poisoned, m.Burned, m.special, m.ownTurnParalyzed, m.PlacedTurn, m.AbilityUsedTurn, cardID(m.Tool))
}

func cardID(c *Card) string {
	if c == nil {
		return "none"
	}
	return c.ID
}

func cardIDs(cards []Card) []string {
	out := make([]string, len(cards))
	for i := range cards {
		out[i] = cards[i].ID
	}
	return out
}
