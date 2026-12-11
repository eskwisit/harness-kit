import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { load } from '../src/profile.ts';
import { CLAUDE_PLUGIN_ID, parseUserSettings, userSettings, userSettingsFiles } from '../src/user-settings.ts';
import { repo } from '../src/testing/repo.ts';

test('parseUserSettings maps the plugin values and ignores the values with a wrong type', () => {
  const s = parseUserSettings({ commit: false, push: 'no', ask: 'destructive', shellAllow: 'pnpm test *, git status', shellDeny: '', worktreeCleanup: false, parallel: 2.5 });
  assert.deepEqual(s, { agents: { commit: false, ask: 'destructive', shell: { allow: ['pnpm test *', 'git status'] } }, worktrees: { cleanup: false }, run: {} });
  assert.deepEqual(parseUserSettings({ ask: 'always', parallel: 3 }), { agents: {}, worktrees: {}, run: { parallel: 3 } });
});

const EMPTY = { agents: {}, worktrees: {}, run: {} };

test('userSettings is empty without settings files and with files that are not JSON', () => {
  const r = repo({ 'bad.json': '{', 'list.json': '[1]' });
  assert.deepEqual(userSettings({ desktop: join(r.root, 'none.json'), claude: join(r.root, 'none.json') }), EMPTY);
  assert.deepEqual(userSettings({ desktop: join(r.root, 'bad.json'), claude: join(r.root, 'list.json') }), EMPTY);
});

test('userSettings reads the Claude Code plugin options and lets the PI-Desktop values win', () => {
  const claude = { pluginConfigs: { [CLAUDE_PLUGIN_ID]: { options: { commit: false, push: false, ask: 'destructive' } }, 'other@x': { options: { parallel: 9 } } } };
  const r = repo({ 'claude.json': JSON.stringify(claude), 'desktop.json': JSON.stringify({ push: true }) });
  const s = userSettings({ desktop: join(r.root, 'desktop.json'), claude: join(r.root, 'claude.json') });
  assert.deepEqual(s, { agents: { commit: false, push: true, ask: 'destructive' }, worktrees: {}, run: {} });
});

test('userSettingsFiles reads only HK_USER_SETTINGS when it is set', () => {
  const before = process.env['HK_USER_SETTINGS'];
  process.env['HK_USER_SETTINGS'] = '/tmp/hk.json';
  try {
    assert.deepEqual(userSettingsFiles(), { desktop: '/tmp/hk.json' });
  } finally {
    if (before === undefined) delete process.env['HK_USER_SETTINGS'];
    else process.env['HK_USER_SETTINGS'] = before;
  }
});

test('load puts the user settings over the defaults and harness.json over the user settings', () => {
  const r = repo({ 'harness.json': JSON.stringify({ agents: { push: true, shell: { deny: ['rm *'] } }, run: { parallel: 6 } }) });
  const user = parseUserSettings({ commit: false, push: false, shellAllow: 'ls', worktreeCleanup: false, parallel: 2 });
  const p = load(r.root, user);
  assert.equal(p.agents.commit, false);
  assert.equal(p.agents.push, true);
  assert.deepEqual(p.agents.shell, { allow: ['ls'], deny: ['rm *'] });
  assert.equal(p.worktrees.cleanup, false);
  assert.equal(p.run.parallel, 6);
  assert.equal(load(r.root).agents.commit, true);
});
