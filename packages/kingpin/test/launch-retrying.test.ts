import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { launchRetrying } from '../src/launch-retrying.ts';
import { launchWithFallback } from '../src/fallback.ts';

const flaky = (failures: number, message: string) => {
  const dir = mkdtempSync(join(tmpdir(), 'hk-retry-'));
  const script = `const fs=require('fs');const f=${JSON.stringify(join(dir, 'n'))};let n=0;try{n=+fs.readFileSync(f)}catch{}fs.writeFileSync(f,String(n+1));if(n<${failures}){console.error(${JSON.stringify(message)});process.exit(1)}console.log('ok')`;
  const file = join(dir, 's.js');
  writeFileSync(file, script);
  return ['node', file];
};

test('a network failure retries the same command and then works', async () => {
  const seen: string[] = [];
  const run = await launchRetrying(flaky(2, 'getaddrinfo ENOTFOUND api'), process.cwd(), process.env, 10_000, undefined, (n, r) => seen.push(`${n}:${r}`), [1, 1, 1]);
  assert.equal(run.code, 0);
  assert.equal(seen.length, 2);
  assert.match(seen[0]!, /^1:.*ENOTFOUND/);
});

test('retries stop after the last wait', async () => {
  const seen: number[] = [];
  const run = await launchRetrying(flaky(9, 'ECONNRESET'), process.cwd(), process.env, 10_000, undefined, (n) => seen.push(n), [1, 1, 1]);
  assert.equal(run.code, 1);
  assert.deepEqual(seen, [1, 2, 3]);
});

test('a failure that is no network error does not retry', async () => {
  const seen: number[] = [];
  const run = await launchRetrying(flaky(9, 'test failed'), process.cwd(), process.env, 10_000, undefined, (n) => seen.push(n), [1]);
  assert.equal(run.code, 1);
  assert.deepEqual(seen, []);
});

test('an abort ends the wait at once', async () => {
  const controller = new AbortController();
  const started = Date.now();
  const run = launchRetrying(flaky(9, 'ETIMEDOUT'), process.cwd(), process.env, 10_000, controller.signal, () => setTimeout(() => controller.abort(), 20), [60_000]);
  assert.equal((await run).code, 1);
  assert.ok(Date.now() - started < 10_000);
});

test('launchWithFallback retries the same model on a network error', async () => {
  const seen: number[] = [];
  process.env['HK_RETRY_DELAY_MS'] = '1';
  try {
    const run = await launchWithFallback(['p/a'], () => flaky(1, 'fetch failed'), process.cwd(), process.env, 10_000, undefined, undefined, (n) => seen.push(n));
    assert.equal(run.code, 0);
    assert.deepEqual(seen, [1]);
  } finally {
    delete process.env['HK_RETRY_DELAY_MS'];
  }
});
