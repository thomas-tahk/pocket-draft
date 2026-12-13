import { useMemo, useState, type ReactNode } from 'react';
import { BattleScreen } from '../battle/BattleScreen';
import type { CardPool } from '../data';
import type { PinnedBot } from '../game/store';
import type { InProgressBattle } from '../stores/run';
import { gauntletCards } from './cardPool';
import { loadDeckFile } from './decksFile';
import { chooseOpponent, beginBattle, newGauntlet, type GauntletRun } from './run';
import { RewardStep } from './RewardView';
import { RunOverView } from './RunOverView';
import { RouteView } from './RouteView';
import { gauntletSink, gauntletStore, useGauntletRun } from './session';
import { StarterView } from './StarterView';
import { indexCards } from './parts';

// What the battle screen is given, made once per battle so its props stay the same across renders
// (a new object each render would restart the game).
type Launch = { deck: string[]; energy: string[] | undefined; bot: PinnedBot; seed: number; resume?: InProgressBattle };

const freshSeed = () => Math.floor(Math.random() * Number.MAX_SAFE_INTEGER);
const setRun = (run: GauntletRun | null) => gauntletStore.getState().setRun(run);

function launchOf(saved: InProgressBattle, resume: boolean): Launch {
  return { deck: saved.yourDeck, energy: saved.energy, bot: { deck: saved.botDeck ?? [], energy: saved.botEnergy }, seed: saved.seed, ...(resume ? { resume: saved } : {}) };
}

// A battle still being played when the page loaded (not left on purpose) goes straight back to it.
function interrupted(run: GauntletRun | null): Launch | null {
  const saved = run?.status === 'active' ? run.inProgress : undefined;
  return saved && !saved.leftAt ? launchOf(saved, true) : null;
}

// `wrap` is the app's screen wrapper: each screen gets its own name, so focus moves to its heading and the battle board keeps its own look.
export function GauntletFlow({ pool, wrap, onHome }: { pool: CardPool; wrap: (name: string, el: ReactNode) => ReactNode; onHome: () => void }) {
  const run = useGauntletRun();
  const data = useMemo(() => { const decks = loadDeckFile(); return { decks, allCards: gauntletCards(pool.fullCards, pool.allCards, decks), draftable: pool.draftableCards, working: pool.working }; }, [pool]);
  const cards = useMemo(() => indexCards(data.allCards), [data]);
  const [launch, setLaunch] = useState<Launch | null>(() => interrupted(run));

  if (launch) {
    return wrap('battle', <BattleScreen deck={launch.deck} energy={launch.energy} bot={launch.bot} seed={launch.seed} resume={launch.resume} sink={gauntletSink} onExit={() => setLaunch(null)} />);
  }
  if (!run || run.status !== 'active') {
    if (run && run.phase === 'over') return <RunOverView run={run} decks={data.decks} cards={cards} pool={pool} wrap={wrap} onHome={onHome} onNewRun={() => setRun(null)} />;
    return wrap('gauntlet-starter', <StarterView starters={data.decks.starters} cards={cards} onHome={onHome} onStart={(id) => setRun(newGauntlet(freshSeed(), id, data))} />);
  }
  if (run.phase === 'reward' || run.phase === 'energy') return wrap('gauntlet-reward', <RewardStep run={run} data={data} cards={cards} onRun={setRun} />);

  const battle = (opponentId: string) => {
    const begun = beginBattle(run.phase === 'choose' ? chooseOpponent(run, opponentId) : run, data.decks);
    if (!begun.inProgress) return;
    setRun(begun);
    setLaunch(launchOf(begun.inProgress, false));
  };
  const resume = () => run.inProgress && setLaunch(launchOf(run.inProgress, true));
  return wrap('gauntlet-route', <RouteView run={run} decks={data.decks} cards={cards} onBattle={battle} onResume={resume} onHome={onHome} />);
}
