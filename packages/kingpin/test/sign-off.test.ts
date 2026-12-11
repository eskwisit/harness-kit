import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { load } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { addDrafts, parseDrafts } from '../src/plan.ts';
import { add, get, list, save } from '../src/store.ts';
import { ticketCommand } from '../src/ticket-command.ts';
import { watchCancel } from '../src/watch-cancel.ts';
import { brief, briefName, VOICES } from '../src/brief.ts';

const ctx = (root: string, lines: string[]) => ({ root: () => root, out: (l: string) => lines.push(l), cli: 'hk' }) as unknown as Parameters<typeof ticketCommand>[1];

test('hk plan makes drafts, and hk ticket ok makes them todo', () => {
  const r = repo();
  const made = addDrafts(r.root, parseDrafts('[{"role":"explorer","goal":"find","paths":[]}]'));
  assert.equal(made[0]?.status, 'draft');
  const out: string[] = [];
  ticketCommand(['ok'], ctx(r.root, out));
  assert.equal(get(r.root, 'T1').status, 'todo');
  assert.match(out[0] ?? '', /T1 todo/);
  assert.throws(() => ticketCommand(['ok', 'T1'], ctx(r.root, out)), /T1 is todo, not draft/);
});

test('hk ticket cancel marks the ticket and aborts the watch of its worker', async () => {
  const r = repo();
  add(r.root, { role: 'explorer', goal: 'g', paths: [] }, false);
  const watch = watchCancel(r.root, 'T1', 10);
  ticketCommand(['cancel', 'T1'], ctx(r.root, []));
  await new Promise((done) => setTimeout(done, 50));
  watch.stop();
  assert.equal(watch.signal.aborted, true);
  save(r.root, { ...get(r.root, 'T1'), status: 'landed' });
  assert.throws(() => ticketCommand(['cancel', 'T1'], ctx(r.root, [])), /T1 is landed/);
});

test('hk brief runs two rounds of the voices and a judge, then writes the brief under .git/hk', async () => {
  const r = repo();
  const calls: string[] = [];
  const made = await brief(load(r.root), 'Add dark mode!', async (role, _system, prompt) => {
    calls.push(role.id);
    return role.id === 'judge' ? `# Dark mode\n${prompt.includes('Second round: skeptic') ? 'ok' : 'bad'}` : `${role.id} view`;
  });
  assert.deepEqual(calls, [...VOICES.map((v) => v.id), ...VOICES.map((v) => v.id), 'judge']);
  assert.match(made.file, /\.git\/hk\/briefs\/\d{4}-\d{2}-\d{2}-add-dark-mode\.md$/);
  assert.equal(existsSync(made.file), true);
  assert.equal(readFileSync(made.file, 'utf8'), '# Dark mode\nok\n');
  assert.equal(briefName('', new Date('2026-12-11')), '2026-12-11-brief.md');
  assert.equal(list(r.root).length, 0);
});
