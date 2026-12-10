# Playmat v2

Revision of the chosen Playmat look (v1 in `../playmat/`, untouched). Shared styles in `style.css`; each screen is a static `.html` plus `*-phone.png` (390x844) and `*-desktop.png` (1280x800). Scrolling pages also have `*-full.png`. Extra states: `starter-picked`, `route-b` (second opponent tapped), `swap-picked` (2 cards marked Out).

Detector: `npx -y impeccable@4.13.2 detect --json docs/chief/look/m5/playmat-v2` exits 0 with `[]`. No waivers.

Sample data: opponent names, lists, starters and log lines are invented for the mockup.
