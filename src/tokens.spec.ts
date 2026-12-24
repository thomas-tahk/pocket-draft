import { test } from '@playwright/test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { THEME_COLOUR } from './theme';

// The two themes (tokens.css): every text pair is 4.5:1 or better, large text and control edges 3:1,
// and no colour is written anywhere else.

type Tokens = Record<string, string>;
const css = readFileSync('src/tokens.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function block(selector: string): Tokens {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, `tokens.css has no "${selector}" block`);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

function hex(tokens: Tokens, name: string): string {
  const value = tokens[name];
  assert.ok(value, `${name} is not defined`);
  const ref = value.match(/^var\((--[\w-]+)\)$/);
  if (ref) return hex(tokens, ref[1]);
  assert.match(value, /^#[0-9a-f]{6}$/i, `${name} must be a plain hex colour to be checked`);
  return value;
}

function luminance(colour: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const PAGE = ['--page-a', '--page-b'];
const PANEL = ['--panel', '--panel-2'];
const HERO = ['--hero-a', '--hero-b'];
const GOLD = ['--gold-top', '--gold'];
// [foregrounds, backgrounds, minimum]
const PAIRS: [string[], string[], number][] = [
  [['--on-page', '--on-page-label', '--danger-ink'], PAGE, 4.5],
  [['--panel-ink', '--panel-mute', '--danger-ink', '--win-ink', '--off-ink'], PANEL, 4.5],
  [['--chip-ink'], ['--chip-bg', '--chip-hover'], 4.5],
  [['--danger-ink'], ['--chip-bg'], 4.5],
  [['--hero-ink'], HERO, 4.5],
  [['--on-gold'], GOLD, 4.5],
  [['--strip-ink', '--strip-mark'], ['--strip'], 4.5],
  [['--danger-on'], ['--danger'], 4.5],
  [['--win-on'], ['--win'], 4.5],
  [['--hp-ink'], ['--hp-pill'], 4.5],
  [['--status-ink'], ['--status-poisoned', '--status-burned', '--status-asleep', '--status-paralyzed', '--status-confused'], 4.5],
  [['--on-scrim'], ['--scrim-solid'], 4.5],
  [['--focus'], [...PAGE, ...PANEL], 3],
  [['--focus-hero'], HERO, 3],
  [['--edge'], [...PAGE, '--panel'], 3],
  [['--sel'], [...PAGE, '--panel'], 3],
];

// A gold button is told apart by its fill or by its edge, whichever stands out from what is behind it.
const goldStandsOut = (tokens: Tokens) =>
  [...PAGE, '--panel'].filter((bg) => Math.max(...['--gold', '--gold-edge'].map((c) => ratio(hex(tokens, c), hex(tokens, bg)))) < 3);

const themes: [string, Tokens][] = [
  ['Midnight Arena', block(':root')],
  ['Daylight Sky', { ...block(':root'), ...block(":root[data-theme='daylight']") }],
];

for (const [name, tokens] of themes) {
  test(`${name}: text and control edges have enough contrast`, () => {
    const failures = PAIRS.flatMap(([fgs, bgs, min]) =>
      fgs.flatMap((fg) =>
        bgs.map((bg) => ({ pair: `${fg} on ${bg}`, got: ratio(hex(tokens, fg), hex(tokens, bg)), min })),
      ),
    ).filter((r) => r.got < r.min);
    assert.deepEqual(failures.map((f) => `${f.pair}: ${f.got.toFixed(2)} < ${f.min}`), []);
    assert.deepEqual(goldStandsOut(tokens), [], 'gold buttons vanish into these');
  });
}

test('the browser theme colour matches the top of each page gradient', () => {
  assert.equal(THEME_COLOUR.midnight, hex(themes[0][1], '--page-a'));
  assert.equal(THEME_COLOUR.daylight, hex(themes[1][1], '--page-a'));
});

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(join(dir, e.name)) : /\.(css|tsx)$/.test(e.name) ? [join(dir, e.name)] : [],
  );

test('colours are written in tokens.css only', () => {
  const literal = /#[0-9a-f]{3,8}\b(?![\w-])|\b(rgba?|hsla?)\(/i;
  const found = sources('src')
    .filter((f) => !f.endsWith('tokens.css'))
    .flatMap((f) =>
      readFileSync(f, 'utf8')
        .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
        .split('\n')
        .filter((line) => literal.test(line))
        .map((line) => `${f}: ${line.trim().slice(0, 80)}`),
    );
  assert.deepEqual(found, []);
});

test('every var() without a fallback is defined somewhere', () => {
  const texts = sources('src').map((f) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''));
  const defined = new Set(texts.flatMap((t) => [...t.matchAll(/(--[\w-]+)['"]?\]?\s*:/g)].map((m) => m[1])));
  const used = new Set(texts.flatMap((t) => [...t.matchAll(/var\((--[\w-]+)\s*\)/g)].map((m) => m[1])));
  assert.deepEqual([...used].filter((name) => !defined.has(name)), []);
});
