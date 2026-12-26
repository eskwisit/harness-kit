import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { hookDir, hookStateFile, SESSION_IDLE_MS } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { endSessionTemp } from '../src/end-session-temp.ts';
import { claimGotcha, GOTCHA_REPEAT_MS, releaseGotchas, resetGotchas } from '../src/gotcha-seen.ts';
import { readState, writeState } from '../src/hook-state.ts';
import { postTool } from '../src/post-tool.ts';

const SEEN_URL = new URL('../src/gotcha-seen.ts', import.meta.url).href;
const COMMANDS_URL = new URL('../src/commands.ts', import.meta.url).href;
const seenDir = (session: string) => join(hookDir(), `${session}.seen`);

function script(source: string, input = '', cwd = process.cwd()): Promise<string> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, ['--conditions=hk-source', '--input-type=module', '-e', source], { cwd });
    let out = '';
    child.stdout.on('data', (d) => (out += String(d)));
    child.on('error', fail);
    child.on('close', () => done(out));
    child.stdin.end(input);
  });
}

test('each agent of a session gets a gotcha one time, and a changed gotcha again', () => {
  const session_id = randomUUID();
  const main = { session_id };
  const sub = { session_id, agent_id: 'a1' };
  assert.deepEqual([main, main, sub, sub].map((i) => claimGotcha(i, '- old')), [true, false, true, false]);
  assert.equal(claimGotcha(main, '- new'), true);
  assert.equal(claimGotcha({ session_id, agent_id: 'a2' }, '- old'), true);
});

test('postTool shows a gotcha that changed in a folder that the agent saw before', () => {
  const r = repo({ 'src/a.ts': '' });
  const input = { session_id: randomUUID(), tool_name: 'Read', tool_input: { file_path: `${r.root}/src/a.ts` } };
  const run = (...lines: string[]) => postTool(r.profile(), input, { blocks: 0 }, () => lines);
  assert.equal(run('- a', '- b'), 'Gotchas for src:\n- a\n- b');
  assert.equal(run('- a', '- b2'), 'Gotchas for src:\n- b2');
});

test('of some parallel processes, one shows the gotcha', async () => {
  const session_id = randomUUID();
  const source = `import { claimGotcha } from ${JSON.stringify(SEEN_URL)}; process.stdout.write(String(claimGotcha(${JSON.stringify({ session_id })}, '- x')));`;
  const out = await Promise.all(Array.from({ length: 6 }, () => script(source)));
  assert.deepEqual(out.sort(), ['false', 'false', 'false', 'false', 'false', 'true']);
});

test('a host without a compaction signal gets the gotcha again after the interval, and Claude Code does not', () => {
  const now = Date.now();
  const later = now + GOTCHA_REPEAT_MS + 1000;
  const pi = { session_id: `pi-1-${randomUUID()}` };
  assert.deepEqual([now, now + 1000, later, later + 1000].map((t) => claimGotcha(pi, '- x', t)), [true, false, true, false]);
  const session_id = randomUUID();
  assert.deepEqual([now, later].map((t) => claimGotcha({ session_id }, '- x', t)), [true, false]);
  assert.deepEqual([now, later].map((t) => claimGotcha({ session_id, agent_id: 'a' }, '- x', t)), [true, true]);
});

test('a compaction event resets only the agent of the event', () => {
  const session_id = randomUUID();
  const sub = { session_id, agent_id: 'a1' };
  const seen = () => [claimGotcha({ session_id }, '- x'), claimGotcha(sub, '- x')];
  seen();
  assert.equal(resetGotchas({ hook_event_name: 'SessionStart', source: 'resume', session_id }), false);
  assert.deepEqual(seen(), [false, false]);
  assert.equal(resetGotchas({ hook_event_name: 'SessionStart', source: 'compact', session_id }), true);
  assert.deepEqual(seen(), [true, false]);
  assert.equal(resetGotchas({ hook_event_name: 'PreCompact', ...sub }), true);
  assert.deepEqual(seen(), [false, true]);
  assert.equal(resetGotchas({ hook_event_name: 'preCompact', conversation_id: session_id }), true);
  assert.deepEqual(seen(), [true, false]);
});

test('hk hook resets the gotchas on a SessionStart after a compaction', async () => {
  const { root } = repo({ 'harness.json': '{"worktrees":{"sessions":false}}\n' });
  const session_id = randomUUID();
  claimGotcha({ session_id }, '- x');
  const source = `import { commands } from ${JSON.stringify(COMMANDS_URL)}; await commands.hook([], { cli: 'hk', root: () => process.cwd(), out: () => undefined, fail: () => 1 });`;
  await script(source, JSON.stringify({ hook_event_name: 'SessionStart', source: 'compact', session_id }), root);
  assert.equal(claimGotcha({ session_id }, '- x'), true);
});

test('a state failure and a missing session id show the gotcha', () => {
  const session_id = randomUUID();
  mkdirSync(hookDir(), { recursive: true });
  writeFileSync(seenDir(session_id), 'not a folder');
  assert.deepEqual([claimGotcha({ session_id }, '- x'), claimGotcha({ session_id }, '- x')], [true, true]);
  assert.deepEqual([claimGotcha({}, '- x'), claimGotcha({}, '- x')], [true, true]);
  rmSync(seenDir(session_id));
});

test('a gotcha whose hook output was lost is new again', () => {
  const input = { session_id: randomUUID() };
  claimGotcha(input, '- x');
  releaseGotchas();
  assert.equal(claimGotcha(input, '- x'), true);
});

test('the end of the session and the idle time remove the marks', () => {
  const [ended, idle] = [randomUUID(), randomUUID()];
  claimGotcha({ session_id: ended }, '- x');
  endSessionTemp(ended, ['/']);
  assert.equal(existsSync(seenDir(ended)), false);
  claimGotcha({ session_id: idle }, '- x');
  const old = new Date(Date.now() - SESSION_IDLE_MS - 60_000);
  for (const p of [join(seenDir(idle), 'main'), seenDir(idle)]) utimesSync(p, old, old);
  claimGotcha({ session_id: randomUUID() }, '- x');
  assert.equal(existsSync(seenDir(idle)), false);
});

test('a broken state file gives a new state, and a failed save throws only with blocked stops', () => {
  const session = randomUUID();
  writeState(session, { blocks: 1, context: true });
  assert.equal(readState(session).context, true);
  writeFileSync(hookStateFile(session), '{"blo');
  assert.deepEqual(readState(session), { blocks: 0 });
  rmSync(hookStateFile(session));
  mkdirSync(join(hookStateFile(session), 'x'), { recursive: true });
  writeState(session, { blocks: 0 });
  assert.throws(() => writeState(session, { blocks: 1 }));
  assert.throws(() => readFileSync(`${hookStateFile(session)}.${process.pid}.tmp`));
});
