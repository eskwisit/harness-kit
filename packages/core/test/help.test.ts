import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commandUsage, overview, wantsHelp } from '../src/help.ts';

test('wantsHelp detects help flags', () => {
  assert.equal(wantsHelp(['--help']), true);
  assert.equal(wantsHelp(['-h']), true);
  assert.equal(wantsHelp(['implementer', '--help']), true);
  assert.equal(wantsHelp(['-m', 'x', '--', '--help']), false);
  assert.equal(wantsHelp([]), false);
});

test('commandUsage prefers command help, then core help, then a generic line', () => {
  assert.equal(commandUsage('x', Object.assign(() => 0, { help: 'own' })), 'own');
  assert.match(commandUsage('init', () => 0), /hk init/);
  assert.match(commandUsage('zzz', () => 0), /hk zzz/);
});

test('overview lists the names', () => {
  assert.match(overview(['a', 'b']), /<a\|b>/);
});
