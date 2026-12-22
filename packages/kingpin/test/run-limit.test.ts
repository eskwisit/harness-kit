import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { run } from '../src/run.ts';
import { add, get } from '../src/store.ts';

test('a usage limit puts the ticket back in todo and stops the run', async () => {
  const bin = mkdtempSync(join(tmpdir(), 'hk-fake-claude-'));
  const out = JSON.stringify({ is_error: true, result: "You've hit your weekly limit · resets 10am (Europe/Zurich)" });
  writeFileSync(join(bin, 'out.json'), out);
  writeFileSync(join(bin, 'claude'), `#!/bin/sh\ncat "${join(bin, 'out.json')}"\nexit 1\n`);
  chmodSync(join(bin, 'claude'), 0o755);
  const r = repo({ 'a.txt': 'x\n' });
  const profile = r.profile();
  const first = add(r.root, { role: 'explorer', goal: 'look', paths: [] }, true, profile);
  const second = add(r.root, { role: 'explorer', goal: 'look again', paths: [], after: [first.id] }, true, profile);
  const lines: string[] = [];
  const saved = process.env['PATH'];
  process.env['PATH'] = `${bin}:${saved}`;
  try {
    const ok = await run(profile, { host: 'claude', parallel: 2, retries: 1, timeoutMin: 1, cli: 'hk', log: (l) => lines.push(l) });
    assert.equal(ok, false);
  } finally {
    process.env['PATH'] = saved;
  }
  assert.equal(get(r.root, first.id).status, 'todo');
  assert.equal(get(r.root, first.id).attempts, 0);
  assert.match(get(r.root, first.id).note ?? '', /^provider limit: .*weekly limit/);
  assert.equal(get(r.root, second.id).status, 'todo');
  assert.ok(lines.some((l) => /Run hk run again after the reset \(10am \(Europe\/Zurich\)\)/.test(l)), lines.join('\n'));
  assert.equal(lines.filter((l) => l.startsWith('start')).length, 1);
});
