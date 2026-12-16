import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { BUILTIN_PLUGINS } from '../src/builtin-plugins.ts';

const packs = [
  { id: 'tailwind', prefix: 'tw.', deps: ['tailwindcss'] },
  { id: 'ngrx', prefix: 'ngrx.', deps: ['@ngrx/signals', '@ngrx/store'] },
  { id: 'sass', prefix: 'sass.', deps: ['sass'] },
  { id: 'echarts', prefix: 'echarts.', deps: ['echarts', 'ngx-echarts'] },
];

const rootWith = (dep: string) => {
  const root = mkdtempSync(join(tmpdir(), 'hk-stack-'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { [dep]: '1.0.0' } }));
  return root;
};

for (const { id, prefix, deps } of packs) {
  const plugin = BUILTIN_PLUGINS[id]!;

  test(`should detect ${id} from each of its packages and from no other`, () => {
    for (const dep of deps) assert.equal(plugin.detect!(rootWith(dep)), true);
    assert.equal(plugin.detect!(rootWith('left-pad')), false);
  });

  test(`should give ${id} rules with unique prefixed ids`, () => {
    const ids = plugin.rules!.map((r) => r.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(ids.every((i) => i.startsWith(prefix)));
  });

  test(`should name a pkg in each ${id} rule that has since or until`, () => {
    for (const r of plugin.rules!) if (r.since || r.until) assert.ok(r.pkg, r.id);
  });
}
