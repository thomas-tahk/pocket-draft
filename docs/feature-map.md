# Feature map

Every feature as the player names it, where it lives, and which Playwright spec covers it. All specs run at 390x844 (phone project in `playwright.config.ts`); `verify-practice.spec.ts` and `verify-menus.spec.ts` (every menu screen, both themes, screenshots) also run 1280x800 (`phone-layout.spec.ts` checks a 1440x900 desktop for the draft screens). Run any spec with `.claude/skills/verify/run.sh e2e/<file>`; how to drive: `.claude/skills/verify/SKILL.md`. "Guess" = mapping inferred from file headers, not run.

| Feature | Code | e2e journey |
|---|---|---|
| Home (Start draft, Continue run, Practice, Past runs, Auto-draft test button) | `src/components/HomeView.tsx`, App.tsx `home` | `opening-screen`, `opening-runs`, `verify-practice` |
| Draft run (20 packs of 5, pick one) | `src/components/DraftView.tsx`, `OfferRow.tsx`, `src/draft/*`, `src/stores/draftStore.ts` | `draft-offer`, `draft-pool`, `draft-tap`, `phone-layout`, `persisted-draft-migration` |
| Abandon draft | `src/components/AbandonDraft.tsx` | `draft-tap` (guess) |
| Shop (Rare Candy, Trainers) | `src/components/ShopView.tsx`, `src/shop/*` | `shop-staples`, `shop-inventory` (unit), `no-free-trainers` |
| Deck build (20 cards, max 2 copies) | `src/components/DeckbuildView.tsx`, `src/game/deck.ts` | `phone-layout`, `no-free-trainers`, `draft-to-battle` |
| Energy Zone picker | `DeckbuildView.tsx`, `src/game/energy.ts` | `energy-picker`, `energy-default`, `energy-carry` |
| Auto-draft (test shortcut) | `HomeView.tsx`, `src/game/api.ts` `autoDeck` | `auto-draft` |
| Deck review / Run screen between battles | `src/components/ReviewView.tsx`, `RunView.tsx`, `src/stores/run.ts` | `run-screen`, `run-record`, `leave-battle` (also `npm run test:e2e:prod`) |
| Practice battle (no run record) | `BattleScreen` `practice` prop, App.tsx `practicing` | **`verify-practice`** (390x844 and 1280x800, plays to the end) |
| Battle (setup, coin flip, hand/bench/Active, attacks, trainers, abilities, bot turn, end screen, concede, history, zoom) | `src/battle/*` (BattleScreen, Board, Setup, PlayLayer, ActiveCard, EndControls, History, useZoom) | `full-game` (whole games), `battle-play`, `battle-layout`, `battle-end`, `battle-history`, `setup-screen`, `setup-edit`, `touch-tap`, `active-card`, `active-aim-tap`, `bench-ability`, `ability-aim-opponent`, `shifting-stream`, `trainer-play`, `choice-overlay`, `end-turn-glow`, `turn-banner`, `opponent-turn`, `card-zoom`, `stadium-zoom`, `long-press`, `energy-icons`, `no-old-screen` |
| Battle motion | `src/battle/motion.ts`, `useBoardMotion.ts` | `motion`, `motion-keys`, `motion-moves`, `motion-results`, `motion-scale` |
| Leave battle / resume (90 s) | `leaveBattle.ts`, `useLeaveExpiry.ts`, `LeaveCountdown.tsx` | `leave-battle` |
| Replay | `src/battle/ReplayView.tsx`, `replayViews.ts`, `replayCaption.ts` | `replay`, `run-record-replay` |
| Run summary / end of run (5 wins or 2 losses) | `src/components/RunSummary.tsx`, `BattleList.tsx` | `end-of-run`, `run-record` |
| Past runs (history) | `src/components/HistoryView.tsx` | `battle-history` is the in-battle move list, not this; `opening-runs` (View last run). Gap: no spec opens Past runs directly (guess) |
| Deck share (code, QR, open `?deck=`) | `src/components/DeckShare.tsx`, `SharedDeckView.tsx`, `src/share/*` | `deck-qr` |
| Theme toggle (auto/light/dark) | `src/components/ThemeToggle.tsx`, `src/theme.ts` | `theme-toggle`, `pocket-look`, `verify-menus` |
| Keyboard / screen-reader access | `src/focus.ts`, `announce.ts`, `Announcer.tsx` | `a11y-keyboard` |
| Gauntlet (PvE roguelite) | not built: coming in M5 (#151/#152); design in `docs/gauntlet.md` | none yet |

## Gaps

- 1280x800 is exercised only by `verify-practice` and `verify-menus`. Other journeys run phone-only.
- Past runs and Abandon draft have no dedicated journey.
- `docs/chief/look/m4-blend/render.spec.ts` is a look-render spec outside `e2e/`; not run by the config.
