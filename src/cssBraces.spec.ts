import { test } from '@playwright/test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// A missing `}` leaves a media query open to the end of the file, so every rule after it silently
// turns desktop-only (gauntlet.css did this). Vite does not fail the build on it.

const cssFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? cssFiles(join(dir, e.name)) : e.name.endsWith('.css') ? [join(dir, e.name)] : []));

function depthAfter(css: string): number {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""').replace(/url\([^)]*\)/g, 'url()');
  let depth = 0;
  for (const ch of bare) {
    depth += ch === '{' ? 1 : ch === '}' ? -1 : 0;
    assert.ok(depth >= 0, 'a } with no matching {');
  }
  return depth;
}

for (const file of cssFiles('src')) {
  test(`${file} has balanced braces`, () => {
    assert.equal(depthAfter(readFileSync(file, 'utf8')), 0, 'a { is never closed');
  });
}
