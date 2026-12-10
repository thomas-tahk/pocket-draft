# Playmat v2

Revision of the chosen Playmat look (v1 in `../playmat/`, untouched). Shared styles in `style.css`, round-2 overrides in `round2.css`; each screen is a static `.html` plus `*-phone.png` (390x844) and `*-desktop.png` (1280x800). Scrolling pages also have `*-full.png`. Extra states: `starter-picked`, `route-b` (second opponent tapped), `swap-picked` (2 cards marked Out).

Detector: `npx -y impeccable@4.13.2 detect --json docs/chief/look/m5/playmat-v2` exits 0 with `[]`. No waivers.

Sample data: opponent names, lists, starters and log lines are invented for the mockup.

Round 2 adds `board-opp` (Kiln's move, End Turn disabled) and `board-log` (phone log sheet open; log sheet is phone-only, desktop shows the log column, so board-log-desktop equals board-desktop).
