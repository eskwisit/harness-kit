import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_AGENTS } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { followUp } from '../src/follow-up.ts';
import { add, list, save } from '../src/store.ts';

test('a landed ticket of a role in agents.review gets one reviewer ticket, and a defect gets one fix ticket', () => {
  const r = repo();
  const profile = r.profile({ agents: { ...DEFAULT_AGENTS, review: ['implementer'] } });
  const t = save(r.root, { ...add(r.root, { role: 'implementer', goal: 'do x', paths: ['src/**'] }, true, profile), status: 'landed' });
  const review = followUp(profile, t);
  assert.deepEqual([review?.role, review?.after, review?.reviewOf], ['reviewer', [t.id], t.id]);
  assert.match(review?.goal ?? '', /DEFECT: <file>:<line>/);
  const clean = followUp(profile, { ...review!, status: 'done', report: 'NONE' });
  assert.equal(clean, undefined);
  const fix = followUp(profile, { ...review!, status: 'done', report: 'DEFECT: src/a.ts:3 off by one' });
  assert.deepEqual([fix?.role, fix?.after, fix?.fixOf], ['implementer', [review!.id], t.id]);
  assert.match(fix?.goal ?? '', /^Fix review T2 of T1: do x\nDEFECT: src\/a\.ts:3 off by one$/);
  assert.equal(followUp(profile, { ...fix!, status: 'landed' }), undefined);
  assert.equal(list(r.root).length, 3);
});

test('a ticket of a role outside agents.review gets no reviewer ticket', () => {
  const r = repo();
  const profile = r.profile();
  const t = save(r.root, { ...add(r.root, { role: 'implementer', goal: 'do x', paths: [] }, true, profile), status: 'landed' });
  assert.equal(followUp(profile, t), undefined);
});
