// Test fixture: a small card pool and a decks file in the shape of #145's
// src/gauntlet/decks.json. Not shipped to players; only the tests import it.
import type { Card, CardType, EnergyType } from '../types/card';
import type { DeckFile } from './decks';
import type { GauntletData } from './offers';

const TYPES: EnergyType[] = ['Grass', 'Fire', 'Water', 'Lightning'];

// Each type is weak to the next one: Grass to Fire, Fire to Water, Water to Lightning.
const WEAK: Partial<Record<CardType, EnergyType>> = { Grass: 'Fire', Fire: 'Water', Water: 'Lightning', Lightning: 'Fighting' };

function pokemon(id: string, name: string, type: CardType, over: Partial<Card> = {}): Card {
  return {
    id, setId: 'T1', number: 1, name, rarity: '◊', exKind: 'regular', cardType: type,
    trainerKind: null, hp: 60, stage: 'Basic', evolvesFrom: null, attacks: [], ability: null,
    weakness: WEAK[type] ?? null, retreat: 1, pack: 'x', trainerText: null, imageThumb: '', imageFull: '',
    artist: null, flavor: null, draftRarity: '◊', isEx: false, isMegaEx: false, ...over,
  };
}

function trainer(id: string, name: string): Card {
  return pokemon(id, name, 'Trainer', { trainerKind: 'Item', hp: null, stage: null, retreat: null, trainerText: 'Draw a card.' });
}

function forType(type: EnergyType): Card[] {
  const t = type.toLowerCase();
  const basics = [1, 2, 3, 4, 5, 6].map((n) => pokemon(`${t}-b${n}`, `${type} Basic ${n}`, type));
  const pup = pokemon(`${t}-pup`, `${type} Pup`, type);
  const dog = pokemon(`${t}-dog`, `${type} Dog`, type, { stage: 'Stage 1', evolvesFrom: `${type} Pup`, rarity: '◊◊', draftRarity: '◊◊' });
  const wolf = pokemon(`${t}-wolf`, `${type} Wolf`, type, { stage: 'Stage 2', evolvesFrom: `${type} Dog`, rarity: '◊◊◊', draftRarity: '◊◊◊' });
  const ex = pokemon(`${t}-ex`, `${type} ex`, type, { exKind: 'ex', isEx: true, rarity: '◊◊◊◊', draftRarity: '◊◊◊◊' });
  // a second line that ends at Stage 1, so the pool has final Stage 1s for 2+2 line offers
  const kit = pokemon(`${t}-kit`, `${type} Kit`, type);
  const cat = pokemon(`${t}-cat`, `${type} Cat`, type, { stage: 'Stage 1', evolvesFrom: `${type} Kit`, rarity: '◊◊', draftRarity: '◊◊' });
  return [...basics, pup, dog, wolf, ex, kit, cat];
}

const TRAINERS = [trainer('tr-ball', 'Poké Ball'), trainer('tr-potion', 'Potion'), trainer('tr-research', 'Professor’s Research')];
const COLORLESS = [pokemon('cl-b1', 'Colorless Basic 1', 'Colorless'), pokemon('cl-b2', 'Colorless Basic 2', 'Colorless')];

// Every card, under-evolutions included (what deckbuild sees).
export const ALL_CARDS: Card[] = [...TYPES.flatMap(forType), ...TRAINERS, ...COLORLESS];
// What the offers draw from: cards nothing evolves from.
export const DRAFTABLE: Card[] = ALL_CARDS.filter((c) => !ALL_CARDS.some((o) => o.evolvesFrom === c.name));

const twice = (ids: string[]) => ids.flatMap((id) => [id, id]);

// 20 cards: 8 basics, a Pup/Dog line, 3 trainers, one more basic.
function deckOf(type: EnergyType, extra: string[] = []): string[] {
  const t = type.toLowerCase();
  const ids = [`${t}-b1`, `${t}-b2`, `${t}-b3`, `${t}-b4`, `${t}-pup`, `${t}-dog`, 'tr-ball', 'tr-potion', 'tr-research', `${t}-b5`];
  return twice(ids.slice(0, 10 - extra.length).concat(extra));
}

// Starters hold no Professor's Research (b6 instead), so a Trainer from a beaten deck always fits.
const starterOf = (type: EnergyType) => deckOf(type).map((id) => (id === 'tr-research' ? `${type.toLowerCase()}-b6` : id));

const opp = (id: string, tier: 'tier1' | 'leader' | 'tier2' | 'champion', type: EnergyType, extra: string[] = []) => ({
  id, name: id, title: tier, tier: tier === 'tier1' ? 't1' : tier === 'tier2' ? 't2' : tier, type, energy: [type], cards: deckOf(type, extra).map((id) => id.replace(/-b1$/, '-b6')), // b6 in place of b1
});

export const FIXTURE_DECKS: DeckFile = {
  starters: [
    { id: 'grass', name: 'Grass starter', energy: ['Grass'], cards: starterOf('Grass') },
    { id: 'fire', name: 'Fire starter', energy: ['Fire'], cards: starterOf('Fire') },
    { id: 'water', name: 'Water starter', energy: ['Water'], cards: starterOf('Water') },
  ],
  opponents: [
    opp('t1-fire-a', 'tier1', 'Fire'), opp('t1-water-a', 'tier1', 'Water'),
    opp('t1-lightning-a', 'tier1', 'Lightning'), opp('t1-fire-b', 'tier1', 'Fire'),
    opp('t1-grass-a', 'tier1', 'Grass'), opp('t1-grass-b', 'tier1', 'Grass'), opp('t1-water-b', 'tier1', 'Water'),
    opp('leader-water', 'leader', 'Water', ['water-ex']), opp('leader-fire', 'leader', 'Fire', ['fire-ex']),
    opp('t2-grass-a', 'tier2', 'Grass'), opp('t2-fire-a', 'tier2', 'Fire'),
    opp('t2-water-a', 'tier2', 'Water'), opp('t2-lightning-a', 'tier2', 'Lightning'),
    opp('champ-lightning', 'champion', 'Lightning', ['lightning-ex']), opp('champ-fire', 'champion', 'Fire', ['fire-ex']),
  ] as DeckFile['opponents'],
};

export const FIXTURE_DATA: GauntletData = { decks: FIXTURE_DECKS, allCards: ALL_CARDS, draftable: DRAFTABLE };
