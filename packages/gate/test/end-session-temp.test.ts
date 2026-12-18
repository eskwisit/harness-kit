import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { hookPendingFile, hookStateFile, sessionTempPaths, warnMarkFile } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { agentHook } from '../src/adapters/index.ts';
import { claudeHook, type HookInput } from '../src/claude-hook.ts';
import { endSessionTemp } from '../src/end-session-temp.ts';
import { firstWarning } from '../src/hook-warning.ts';
import { writeState } from '../src/hook-state.ts';
import { addPending } from '../src/pending.ts';
import { hookInput } from '../src/pi-extension.ts';

const id = (name: string) => `${name}-${process.pid}-${Date.now()}`;
const folder = () => mkdtempSync(join(tmpdir(), 'hk-end-test-'));

function seed(session: string, cwd: string): string[] {
  const paths = sessionTempPaths(session, cwd);
  for (const path of paths) {
    if (path.includes('mumble')) {
      mkdirSync(path, { recursive: true });
      writeFileSync(join(path, 'out.txt'), 'x');
    } else {
      mkdirSync(join(path, '..'), { recursive: true });
      writeFileSync(path, '{}');
    }
  }
  return paths;
}

const gone = (paths: string[]) => paths.filter((p) => existsSync(p));

test('endSessionTemp removes the files of the session in each folder, keeps other sessions and ignores missing folders', () => {
  const [session, other] = [id('end'), id('keep')];
  const [cwd, worktree, main] = [folder(), folder(), folder()];
  const mine = [...seed(session, cwd), ...seed(session, worktree), ...seed(session, main)];
  const theirs = [...seed(other, cwd), ...seed(other, worktree)];
  const removed = endSessionTemp(session, [cwd, worktree, join(main, 'removed'), main, undefined, cwd]);
  assert.ok(removed.includes(join(worktree, '.hk', 'mumble', session)));
  assert.ok(removed.includes(join(main, '.hk', 'mumble', session)));
  assert.deepEqual(gone(mine), []);
  assert.equal(gone(theirs).length, theirs.length);
  assert.deepEqual(endSessionTemp(session, [cwd, worktree, main]), []);
  endSessionTemp(other, [cwd, worktree]);
});

test('the hook state, the pending failures and the warning mark use the paths of core, and the end of the session removes them', () => {
  const session = id('paths');
  writeState(session, { folders: [], blocks: 0 });
  addPending(session, { role: 'r', check: 'c', sig: 's', text: 't', paths: [] });
  assert.equal(firstWarning(session), true);
  const files = [hookStateFile(session), hookPendingFile(session), warnMarkFile(session)];
  assert.equal(gone(files).length, 3);
  endSessionTemp(session, [folder()]);
  assert.deepEqual(gone(files), []);
});

test('the SessionEnd hook removes the 7 temporary paths of the session and none of another session, also when they are missing', async () => {
  const r = repo();
  const [session, other] = [id('claude'), id('other')];
  const mine = seed(session, r.root);
  const theirs = seed(other, r.root);
  assert.equal(mine.length, 7);
  assert.equal(await claudeHook({ hook_event_name: 'SessionEnd', session_id: session, cwd: r.root }, r.root), null);
  assert.deepEqual(gone(mine), []);
  assert.equal(gone(theirs).length, 7);
  assert.equal(await claudeHook({ hook_event_name: 'SessionEnd', session_id: session, cwd: r.root }, r.root), null);
  endSessionTemp(other, [r.root]);
});

test('the sessionEnd event of Cursor removes the temporary files of the conversation', async () => {
  const r = repo();
  const session = id('cursor');
  const mine = seed(session, r.root);
  const before = process.env['HK_AGENT_BY'];
  await agentHook('cursor', { hook_event_name: 'sessionEnd', conversation_id: session, workspace_roots: [r.root] }, r.root);
  if (before === undefined) delete process.env['HK_AGENT_BY'];
  else process.env['HK_AGENT_BY'] = before;
  assert.deepEqual(gone(mine), []);
});

test('the SessionEnd input of the pi extension removes the temporary files of the pi session', async () => {
  const r = repo();
  const session = `pi-${process.pid}-${Date.now()}`;
  const mine = seed(session, r.root);
  await claudeHook(hookInput('SessionEnd', session) as HookInput, r.root);
  assert.deepEqual(gone(mine), []);
});
