import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { desktopModels, withDesktopModels } from '../src/desktop-catalog.ts';
import { candidates } from '../src/models.ts';

const facts = new Map([
  ['anthropic/claude-opus-5', { price: 30, released: '2026-07-24' }],
  ['anthropic/claude-opus-5-5', { price: 24, released: '2026-09-22' }],
  ['anthropic/claude-sonnet-5-5', { price: 12 }],
]);

function desktopDb(): string {
  const db = join(mkdtempSync(join(tmpdir(), 'hk-desk-')), 'pi.sqlite');
  const config = (models: object[]) => JSON.stringify({ models }).replaceAll("'", "''");
  const on = config([
    { id: 'claude-opus-5-5', availableForSubagents: true, thinkingLevels: ['low', 'medium'] },
    { id: 'claude-sonnet-5-5', availableForSubagents: true, thinkingLevels: ['low', 'medium'] },
    { id: 'claude-fable-5-2', thinkingLevels: ['low'] },
  ]);
  const off = config([{ id: 'gpt-9', availableForSubagents: true }]);
  const sql = [
    'create table providers (id text, vendor_key text, enabled integer, config_json text);',
    `insert into providers values ('a', 'anthropic', 1, '${on}'), ('b', 'anthropic', 1, '${on}'), ('c', 'openai', 0, '${off}');`,
  ].join('\n');
  execFileSync('sqlite3', [db, sql]);
  return db;
}

test('desktopModels gives only the subagent models of the enabled PI-Desktop providers, one time each', () => {
  const found = desktopModels(desktopDb());
  assert.deepEqual(found, [
    { provider: 'anthropic', id: 'claude-opus-5-5', levels: ['low', 'medium'] },
    { provider: 'anthropic', id: 'claude-sonnet-5-5', levels: ['low', 'medium'] },
  ]);
});

test('without the database of PI-Desktop, there is no PI-Desktop model', () => {
  assert.deepEqual(desktopModels('/no/such/pi.sqlite'), []);
});

test('the PI-Desktop catalog adds facts to the PI-Desktop models and adds no other known model', () => {
  const all = withDesktopModels([{ provider: 'anthropic', id: 'claude-opus-5-5' }], facts);
  assert.deepEqual(all, [{ provider: 'anthropic', id: 'claude-opus-5-5', price: 24, released: '2026-09-22' }]);
});

test('a model of the profile that PI-Desktop does not give does not go into a PI-Desktop subagent file', () => {
  const all = withDesktopModels([{ provider: 'anthropic', id: 'claude-opus-5-5' }], facts);
  const got = candidates('pi-desktop', { id: 'ui', tier: 'large' }, { large: ['anthropic/claude-opus-5', 'google/gemini-4-neon'] }, all, 'google');
  assert.ok(!got.includes('anthropic/claude-opus-5') && !got.includes('google/gemini-4-neon'));
});

test('a tier model of the profile selects a model that PI-Desktop gives', () => {
  const all = withDesktopModels([{ provider: 'anthropic', id: 'claude-opus-5-5' }], facts);
  assert.equal(candidates('pi-desktop', { id: 'ui', tier: 'large' }, { large: ['opus'] }, all, 'google')[0], 'anthropic/claude-opus-5-5');
});

test('without PI-Desktop models, a PI-Desktop subagent gets no model', () => {
  assert.deepEqual(candidates('pi-desktop', { id: 'ui', tier: 'large' }, { large: ['anthropic/claude-opus-5'] }, [], 'anthropic'), []);
});
