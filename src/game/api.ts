import type { PinnedBot } from './store';
import type { GameView, Move, MoveResp, BotResp } from './types';

// Thin wrappers over the Go server's /api endpoints. Relative URLs resolve via
// the Vite proxy in dev (see vite.config.ts).

export async function asJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    // The server returns { error: "reason" } on a rejected request; surface it
    // so failures aren't opaque "400 Bad Request" messages.
    let detail = '';
    try {
      const body = (await res.json()) as { error?: string };
      if (typeof body?.error === 'string') detail = `: ${body.error}`;
    } catch {
      // non-JSON body — fall back to the status line
    }
    throw new Error(`${res.status} ${res.statusText}${detail}`);
  }
  return (await res.json()) as T;
}

export function newGame(opts: { deck?: string[]; seed?: number; energy?: string[]; bot?: PinnedBot } = {}): Promise<GameView> {
  const { deck, seed, energy, bot } = opts;
  const body = deck
    ? JSON.stringify({
        you: deck,
        seed,
        energy: energy?.length ? energy : undefined,
        bot: bot?.deck.length ? bot.deck : undefined,
        botEnergy: bot?.energy?.length ? bot.energy : undefined,
      })
    : seed !== undefined
      ? JSON.stringify({ seed })
      : undefined;
  return fetch('/api/new', {
    method: 'POST',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body,
  }).then((r) => asJson<GameView>(r));
}

// A whole draft done by the engine: the picks and a legal 20-card deck. The
// "Auto-draft" test shortcut.
export async function autoDeck(): Promise<{ picks: string[]; deck: string[] }> {
  const got = await fetch('/api/autodeck', { method: 'POST' }).then((r) =>
    asJson<{ picks?: string[]; deck?: string[]; error?: string }>(r),
  );
  if (!got.picks || !got.deck) throw new Error(got.error ?? 'auto-draft failed');
  return { picks: got.picks, deck: got.deck };
}

export function getState(): Promise<GameView> {
  return fetch('/api/state').then((r) => asJson<GameView>(r));
}

export function sendMove(move: Move): Promise<MoveResp> {
  return fetch('/api/move', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(move),
  }).then((r) => asJson<MoveResp>(r));
}

export function botMove(): Promise<BotResp> {
  return fetch('/api/bot', { method: 'POST' }).then((r) => asJson<BotResp>(r));
}
