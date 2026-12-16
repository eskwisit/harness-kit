import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { role } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { argv } from '../src/host.ts';
import { workerMcp } from '../src/worker-mcp.ts';

const mcp = JSON.stringify({ mcpServers: { c7: { command: 'npx', args: ['@upstash/context7-mcp'], env: { KEY: 'sekret' } }, pw: { command: 'npx', args: ['@playwright/mcp'] } } });

test('a claude worker gets a config file with only the servers of its role', () => {
  const r = repo({ '.mcp.json': mcp });
  const home = mkdtempSync(join(tmpdir(), 'hk-home-'));
  const file = workerMcp('claude', r.profile(), 'implementer', 't1', home);
  assert.ok(file);
  const config = JSON.parse(readFileSync(file, 'utf8')) as { mcpServers: Record<string, unknown> };
  assert.deepEqual(Object.keys(config.mcpServers), ['c7']);
  assert.doesNotMatch(readFileSync(file, 'utf8'), /sekret/);
  assert.match(readFileSync(file, 'utf8'), /\$\{KEY\}/);
  const e2e = JSON.parse(readFileSync(workerMcp('claude', r.profile(), 'e2e-tester', 't2', home) ?? '', 'utf8')) as { mcpServers: Record<string, unknown> };
  assert.deepEqual(Object.keys(e2e.mcpServers), ['c7', 'pw']);
  const cmd = argv('claude', role('implementer'), 's', 'm', undefined, undefined, file);
  assert.equal(cmd[cmd.indexOf('--mcp-config') + 1], file);
  assert.ok(cmd.includes('--strict-mcp-config'));
});

test('no config for pi, for mcp false or without servers', () => {
  const r = repo({ '.mcp.json': mcp });
  const home = mkdtempSync(join(tmpdir(), 'hk-home-'));
  assert.equal(workerMcp('pi', r.profile(), 'implementer', 't3', home), undefined);
  assert.equal(workerMcp('claude', r.profile({ mcp: false }), 'implementer', 't3', home), undefined);
  assert.equal(workerMcp('claude', repo().profile(), 'implementer', 't3', home), undefined);
  assert.equal(argv('claude', role('implementer'), 's', 'm', undefined).includes('--mcp-config'), false);
  assert.equal(argv('pi', role('implementer'), 's', 'm', undefined, undefined, 'x').includes('--mcp-config'), false);
});
