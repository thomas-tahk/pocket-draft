import { test } from '@playwright/test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Regex lookbehind throws a SyntaxError on iOS Safari before 16.4, which blanks the whole page.
// (History.tsx imports components, so this reads the sources instead of loading them.)
const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !e.name.endsWith('.spec.ts') ? [join(dir, e.name)] : []));

test('no source uses a regex lookbehind', () => {
  const bad = sources('src').filter((f) => /\(\?<[=!]/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(bad, []);
});
