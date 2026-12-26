import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative } from 'node:path';
import { test, type TestContext } from 'node:test';
import { shrinkWithOriginal } from '../src/shrink.ts';
import { localRoot, store } from '../src/store.ts';

const EIGHT_DAYS_MS = 8 * 24 * 60 * 60 * 1000;

function tempCwd(t: TestContext): string {
  const cwd = mkdtempSync(join(tmpdir(), 'mumble-store-'));
  t.after(() => {
    chmodSync(cwd, 0o700);
    rmSync(cwd, { recursive: true, force: true });
  });
  return cwd;
}

const hashName = (text: string) => `${createHash('sha256').update(text).digest('hex').slice(0, 12)}.txt`;

test('store writes the full text under the cwd', (t) => {
  const cwd = tempCwd(t);
  const file = store('session-a', 'full text', cwd);
  assert.equal(file, join(localRoot(cwd), 'session-a', hashName('full text')));
  assert.equal(localRoot(cwd), join(cwd, '.hk', 'mumble'));
  assert.equal(readFileSync(file!, 'utf8'), 'full text');
});

test('store writes a .gitignore that ignores all', (t) => {
  const cwd = tempCwd(t);
  store('session-a', 'text', cwd);
  assert.equal(readFileSync(join(localRoot(cwd), '.gitignore'), 'utf8'), '*\n');
});

test('store keeps an existing .gitignore', (t) => {
  const cwd = tempCwd(t);
  mkdirSync(localRoot(cwd), { recursive: true });
  writeFileSync(join(localRoot(cwd), '.gitignore'), 'custom\n');
  store('session-a', 'text', cwd);
  assert.equal(readFileSync(join(localRoot(cwd), '.gitignore'), 'utf8'), 'custom\n');
});

test('store removes old session folders and keeps fresh and current ones', (t) => {
  const cwd = tempCwd(t);
  const root = localRoot(cwd);
  const old = new Date(Date.now() - EIGHT_DAYS_MS);
  for (const name of ['old-session', 'fresh-session', 'current-session']) mkdirSync(join(root, name), { recursive: true });
  utimesSync(join(root, 'old-session'), old, old);
  utimesSync(join(root, 'current-session'), old, old);
  store('current-session', 'text', cwd);
  assert.equal(existsSync(join(root, 'old-session')), false);
  assert.equal(existsSync(join(root, 'fresh-session')), true);
  assert.equal(existsSync(join(root, 'current-session')), true);
});

test('store falls back to tmpdir when the cwd is read-only', { skip: process.getuid?.() === 0 }, (t) => {
  const cwd = tempCwd(t);
  chmodSync(cwd, 0o500);
  const session = `fallback-${process.pid}`;
  t.after(() => rmSync(join(tmpdir(), 'mumble', session), { recursive: true, force: true }));
  const file = store(session, 'fallback text', cwd);
  assert.equal(file, join(tmpdir(), 'mumble', session, hashName('fallback text')));
  assert.equal(readFileSync(file!, 'utf8'), 'fallback text');
});

test('store gives an absolute path for a relative cwd', (t) => {
  const cwd = tempCwd(t);
  const file = store('session-a', 'text', relative(process.cwd(), cwd));
  assert.ok(isAbsolute(file!));
  assert.equal(file, join(cwd, '.hk', 'mumble', 'session-a', hashName('text')));
});

test('the original line has the absolute path of the full text', (t) => {
  const cwd = tempCwd(t);
  const text = Array.from({ length: 300 }, (_, i) => `l${i} ${'y'.repeat(30)}`).join('\n');
  const out = shrinkWithOriginal('session-a', text, undefined, relative(process.cwd(), cwd))!;
  const path = join(cwd, '.hk', 'mumble', 'session-a', hashName(text));
  assert.ok(out.endsWith(`original (${text.length} chars): ${path}`));
});
