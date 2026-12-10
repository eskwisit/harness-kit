import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { inbox, MAX_INBOX, MAX_TEXT, post, sessions, take } from '../src/bus.ts';

test('take gives the messages for a session one time, with the messages to all from others', () => {
  const r = repo();
  post(r.root, 'ui', 'api', 'which route?');
  post(r.root, 'ui', 'all', 'I change the theme');
  post(r.root, 'api', 'all', 'I add a route');
  post(r.root, 'api', 'ui', '/users');
  assert.deepEqual(take(r.root, 'api').map((m) => m.text), ['which route?', 'I change the theme']);
  assert.deepEqual(take(r.root, 'api'), []);
  assert.deepEqual(take(r.root, 'ui').map((m) => m.text), ['I add a route', '/users']);
  assert.deepEqual(sessions(r.root), ['api', 'ui']);
});

test('take stops at the limit and keeps the rest for the next delivery', () => {
  const r = repo();
  for (let i = 0; i < 3; i++) post(r.root, 'a', 'b', 'x'.repeat(MAX_TEXT + 50));
  const first = take(r.root, 'b', MAX_INBOX);
  assert.equal(first.length, 2);
  assert.equal(first[0]!.text.length, MAX_TEXT);
  assert.equal(take(r.root, 'b', MAX_INBOX).length, 1);
});

test('inbox gives the messages for HK_SESSION as context text', () => {
  const r = repo();
  process.env['HK_SESSION'] = 'ui';
  try {
    post(r.root, 'api', 'ui', 'the route is /users');
    assert.match(inbox(r.root), /Messages from other sessions[^\n]*\n- api: the route is \/users/);
    assert.equal(inbox(r.root), '');
  } finally {
    delete process.env['HK_SESSION'];
  }
});
