import type { GameView } from '../game/types';

// Each turn start flashes a banner, YOUR TURN or OPPONENT'S TURN, in different
// colours. The key restarts the CSS flash on every new turn; the animation hides it again.
export function TurnBanner({ view }: { view: GameView }) {
  if (view.phase !== 'main') return null;
  const yours = view.active === 0;
  return (
    <div key={view.turn} className="bt-turn-banner" data-testid="turn-banner" data-side={yours ? 'you' : 'opponent'} role="status">
      {yours ? 'YOUR TURN' : "OPPONENT'S TURN"}
    </div>
  );
}

// Playmat v2: whose turn it is stays on the board. Gold for you, blue for the opponent; the flash above still plays on top.
export function TurnBar({ view }: { view: GameView }) {
  const side = view.phase !== 'main' ? 'none' : view.active === 0 ? 'you' : 'opponent';
  return (
    <div className="bt-turnbar" data-testid="turn-bar" data-side={side}>
      {side !== 'none' && <><b>{side === 'you' ? 'Your turn' : "Opponent's turn"}</b> <span>Turn {view.turn}</span></>}
    </div>
  );
}
