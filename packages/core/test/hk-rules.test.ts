import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hkRules, inPiDesktop } from '../src/hk-rules.ts';
import { repo } from '../src/testing/repo.ts';

const SHELL = { PI_DESKTOP_DATA_DIR: '/d', PI_DESKTOP_ELECTRON_PID: '1' };
const RUNTIME = { PI_DESKTOP_DATA_DIR: '/d', ELECTRON_RUN_AS_NODE: '1' };

test('only a process of the PI Desktop runtime is PI Desktop', () => {
  assert.equal(inPiDesktop(RUNTIME), true);
  for (const env of [{}, SHELL, { ELECTRON_RUN_AS_NODE: '1' }, { ...RUNTIME, HK_TICKET: 'T1' }]) assert.equal(inPiDesktop(env), false);
});

test('the rules for PI Desktop have no wait loop for the gate, and the other rules stay', () => {
  const profile = repo().profile();
  const usual = hkRules(profile, {});
  const desktop = hkRules(profile, RUNTIME);
  assert.deepEqual(hkRules(profile, SHELL), usual);
  assert.match(usual.join('\n'), /gate <role> --fast --background`, then run `.+ gate --wait <id>` until it ends/);
  assert.doesNotMatch(desktop.join('\n'), /--fast --background|gate --wait/);
  assert.match(desktop.join('\n'), /PI Desktop gives you the result when the command ends/);
  assert.equal(desktop.filter((l) => !usual.includes(l)).length, 2);
});
