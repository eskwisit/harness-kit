import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withoutSession } from '../src/without-session.ts';

test('withoutSession drops every session variable and keeps the ticket', () => {
  const env = withoutSession({ HK_SESSION: 'a', HK_SESSION_PID: '1', HK_PARENT_SESSION: 'b', HK_PARENT_PID: '2', HK_TICKET: 'T1', PATH: '/bin' });
  assert.deepEqual(env, { HK_TICKET: 'T1', PATH: '/bin' });
});
