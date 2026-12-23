import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withoutHostDelegation, withPrompt } from '../src/without-host-delegation.ts';

const host = '## Delegation\nDo the work yourself by default. Delegate only bounded, independent tasks with a clear benefit over direct execution.\nNo recursive delegation, duplicate work, or agent debates.';

test('the host lines that tell the agent to do the work itself go out of the system prompt', () => {
  const out = withoutHostDelegation(host);
  assert.doesNotMatch(out, /Do the work yourself/);
  assert.doesNotMatch(out, /Delegate only bounded/);
  assert.match(out, /## Delegation\n/);
  assert.match(out, /No recursive delegation/);
});

test('the pi extension adds the hk text after the host prompt without its delegation lines', () => {
  assert.equal(withPrompt(host, 'hk rules', false)?.systemPrompt, `${withoutHostDelegation(host)}\n\nhk rules`);
  assert.equal(withPrompt(host, '', false)?.systemPrompt, withoutHostDelegation(host));
  assert.equal(withPrompt('p', '', false), undefined);
  assert.equal(withPrompt(host, '', true), undefined);
  assert.equal(withPrompt(undefined, 'hk', false)?.systemPrompt, '\n\nhk');
});
