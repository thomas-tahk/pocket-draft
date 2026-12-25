package main

import "sort"

// TEMPORARY (approved plan, "Draft pool during milestones 1–3"): until
// milestone 4 finishes card text, the draft only offers cards whose text the
// engine already plays, so every drafted deck is a legal 20. Milestone 4's last
// issue (4.15) deletes this file, the filter line in toDraftablePool,
// public/data/draft-pool.json and its reader in src/data/loader.ts.
//
// This Go code is the one source of truth. The SPA reads the same answer from
// public/data/draft-pool.json, which TestDraftPoolFileMatchesTheEngine keeps
// in step (regenerate with PD_WRITE_DRAFT_POOL=1).

// onlyWorkingTextInDraft is the switch.
const onlyWorkingTextInDraft = true

// draftPoolFile is relative to the server's working directory, like cardsPath.
const draftPoolFile = "../public/data/draft-pool.json"

// textWorks reports whether the engine can play rc as printed: it converts to
// an engine card, a Trainer's text is built, its Ability (if any) has a
// wording in abilityTexts, every attack with text has an authored effect in
// effectsByID, and, for an evolution, some printing of its earlier stage works
// too (else it could never be played).
func textWorks(rc rawCard) bool {
	return ownTextWorks(rc) && lineWorks(rc)
}

// lineWorks reports whether every earlier stage of rc has a working printing.
func lineWorks(rc rawCard) bool {
	if rc.EvolvesFrom == "" {
		return true
	}
	for _, prev := range rawByID {
		if prev.Name == rc.EvolvesFrom && textWorks(prev) {
			return true
		}
	}
	return false
}

func ownTextWorks(rc rawCard) bool {
	c, err := toEngineCard(rc)
	if err != nil {
		return false
	}
	if c.IsTrainer() && !c.TextBuilt() {
		return false
	}
	if rc.Ability != nil && c.Ability == nil {
		return false
	}
	for _, a := range rc.Attacks {
		if a.Effect != "" && effectsByID[rc.ID][a.Name] == nil {
			return false
		}
	}
	return true
}

// keepWorkingText drops the cards whose text doesn't work yet, when the switch
// is on.
func keepWorkingText(pool []draftCard) []draftCard {
	if !onlyWorkingTextInDraft {
		return pool
	}
	out := make([]draftCard, 0, len(pool))
	for _, c := range pool {
		if textWorks(c.rawCard) {
			out = append(out, c)
		}
	}
	return out
}

// draftPoolFileJSON is what the SPA reads: the switch, the ids the draft may
// offer, every card id whose text works, which limits what deckbuild offers
// (owner 2026-10-19 (1): every deck is 20 working cards), and the types each
// pool Trainer supports by name (draft_type_support.go), which the SPA's
// offers lean with.
type draftPoolFileJSON struct {
	OnlyWorkingText bool                `json:"onlyWorkingText"`
	IDs             []string            `json:"ids"`
	Working         []string            `json:"working"`
	SupportTypes    map[string][]string `json:"supportTypes"`
	TrainerNeeds    map[string][]string `json:"trainerNeeds"` // Trainer name -> pool Pokémon that unlock it
	FossilLines     []string            `json:"fossilLines"`  // pool Pokémon that field no Basic
}

// workingIDs lists, sorted, every loaded card whose text the engine plays.
func workingIDs() []string {
	ids := make([]string, 0, len(rawByID))
	for id, rc := range rawByID {
		if textWorks(rc) {
			ids = append(ids, id)
		}
	}
	sort.Strings(ids)
	return ids
}

func draftPoolFileContents() draftPoolFileJSON {
	pool := toDraftablePool()
	ids := make([]string, len(pool))
	for i, c := range pool {
		ids[i] = c.ID
	}
	return draftPoolFileJSON{OnlyWorkingText: onlyWorkingTextInDraft, IDs: ids, Working: workingIDs(), SupportTypes: supportTypesByName(pool), TrainerNeeds: trainerNeedsByName(pool), FossilLines: fossilLineIDs(pool)}
}
