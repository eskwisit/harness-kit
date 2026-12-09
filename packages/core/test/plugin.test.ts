import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadPlugins } from '../src/plugin.ts';
import { repo } from '../src/testing/repo.ts';

const pkg = (name: string, exports: object) => JSON.stringify({ name, type: 'module', exports });

test('loadPlugins skips a harness that is not installed and warns for a harness that does not load', async () => {
  const r = repo({
    'node_modules/@t/good/package.json': pkg('@t/good', { './plugin': './plugin.js' }),
    'node_modules/@t/good/plugin.js': 'export const plugin = { context: () => ["good"] };\n',
    'node_modules/@t/broken/package.json': pkg('@t/broken', { './plugin': './plugin.js' }),
    'node_modules/@t/broken/plugin.js': 'import "@t/absent-dependency";\nexport const plugin = {};\n',
    'node_modules/@t/old/package.json': pkg('@t/old', { '.': './index.js' }),
    'node_modules/@t/old/index.js': 'export const x = 1;\n',
    'node_modules/@t/empty/package.json': pkg('@t/empty', { './plugin': './plugin.js' }),
    'node_modules/@t/empty/plugin.js': 'export const other = 1;\n',
  });
  const lines: string[] = [];
  const plugins = await loadPlugins(r.root, ['@t/good', '@t/absent', '@t/broken', '@t/old', '@t/empty'], (l) => lines.push(l));
  assert.deepEqual(plugins.map((p) => p.context?.(r.root, [])), [['good']]);
  const text = lines.sort().join('\n');
  assert.equal(lines.length, 3);
  assert.match(text, /@t\/broken did not load/);
  assert.match(text, /@t\/old is installed but has no plugin/);
  assert.match(text, /@t\/empty has no plugin export/);
});
