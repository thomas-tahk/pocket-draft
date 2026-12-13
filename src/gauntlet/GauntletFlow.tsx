import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { BattleScreen } from '../battle/BattleScreen';
import type { CardPool } from '../data';
import type { PinnedBot } from '../game/store';
import type { InProgressBattle } from '../stores/run';
import { loadDeckFile } from './decksFile';
import { chooseEnergy, chooseOpponent, beginBattle, newGauntlet, skipReward, ROUTE_SHAPE, type GauntletRun } from './run';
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

// A finished run. Placeholder until the run-over screen (#155): the result and a way out.
function RunOver({ run, onHome }: { run: GauntletRun; onHome: () => void }) {
  const title = run.status === 'won' ? 'Gauntlet won' : run.status === 'lost' ? 'Gauntlet lost' : 'Gauntlet ended';
  return (
    <main className="g-screen">
      <div className="g-head"><h1>{title}</h1><p>{run.results.filter((r) => r.result === 'win').length} of {ROUTE_SHAPE.length} fights won.</p></div>
      <div className="g-cta"><button className="btn-primary" onClick={onHome}>Home</button></div>
    </main>
  );
}

// `wrap` is the app's screen wrapper: each screen gets its own name, so focus moves to its heading and the battle board keeps its own look.
export function GauntletFlow({ pool, wrap, onHome }: { pool: CardPool; wrap: (name: string, el: ReactNode) => ReactNode; onHome: () => void }) {
  const run = useGauntletRun();
  const data = useMemo(() => ({ decks: loadDeckFile(), allCards: pool.fullCards, draftable: pool.draftableCards }), [pool]);
  const cards = useMemo(() => indexCards(pool.fullCards), [pool]);
  const [launch, setLaunch] = useState<Launch | null>(() => interrupted(run));

  // Placeholder until the reward screens (#152): a win or a loss skips its pick (the consolation pick
  // included) and the Leader's Energy choice keeps one type, so the route comes straight back.
  useEffect(() => {
    if (launch || !run) return;
    if (run.phase === 'reward') setRun(skipReward(run, data));
    else if (run.phase === 'energy') setRun(chooseEnergy(run, null, data));
  }, [launch, run, data]);

  if (launch) {
    return wrap('battle', <BattleScreen deck={launch.deck} energy={launch.energy} bot={launch.bot} seed={launch.seed} resume={launch.resume} sink={gauntletSink} onExit={() => setLaunch(null)} />);
  }
  if (!run || run.status !== 'active') {
    if (run && run.phase === 'over') return wrap('gauntlet-over', <RunOver run={run} onHome={onHome} />);
    return wrap('gauntlet-starter', <StarterView starters={data.decks.starters} cards={cards} onHome={onHome} onStart={(id) => setRun(newGauntlet(freshSeed(), id, data))} />);
  }
  if (run.phase !== 'choose' && run.phase !== 'fight') return null; // a reward or Energy step the effect above is skipping

  const battle = (opponentId: string) => {
    const begun = beginBattle(run.phase === 'choose' ? chooseOpponent(run, opponentId) : run, data.decks);
    if (!begun.inProgress) return;
    setRun(begun);
    setLaunch(launchOf(begun.inProgress, false));
  };
  const resume = () => run.inProgress && setLaunch(launchOf(run.inProgress, true));
  return wrap('gauntlet-route', <RouteView run={run} decks={data.decks} cards={cards} onBattle={battle} onResume={resume} onHome={onHome} />);
}
