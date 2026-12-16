import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { jj, jjInstalled } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { commit } from '../src/commit.ts';

test('hk commit fills an empty jj author from the config', { skip: !jjInstalled() }, () => {
  const saved = { ...process.env };
  const config = join(mkdtempSync(join(tmpdir(), 'hk-jjconf-')), 'config.toml');
  writeFileSync(config, '');
  process.env['JJ_CONFIG'] = config;
  delete process.env['JJ_USER'];
  delete process.env['JJ_EMAIL'];
  try {
    const r = repo({ 'a.txt': 'a\n' });
    execFileSync('jj', ['git', 'init', '--colocate'], { cwd: r.root, stdio: 'ignore' });
    writeFileSync(join(r.root, 'b.txt'), 'b\n');
    assert.equal(jj(r.root, ['log', '--no-graph', '-r', '@', '-T', 'author.email()']), '');
    process.env['JJ_USER'] = 'Ann';
    process.env['JJ_EMAIL'] = 'ann@x';
    commit(r.profile({ commit: { types: ['feat'], scopes: [], sign: false } }), 'feat: add b', ['b.txt']);
    assert.equal(jj(r.root, ['log', '--no-graph', '-r', '@-', '-T', 'author.name() ++ " " ++ author.email()']), 'Ann ann@x');
  } finally {
    for (const k of ['JJ_CONFIG', 'JJ_USER', 'JJ_EMAIL']) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});
