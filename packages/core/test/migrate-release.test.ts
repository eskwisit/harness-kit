import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { repo } from '../src/testing/repo.ts';
import { migrateRelease } from '../src/migrate-release.ts';

test('migrateRelease cleans the commit-msg hooks one time for each hk version', () => {
  const r = repo();
  mkdirSync(join(r.root, '.husky'), { recursive: true });
  writeFileSync(join(r.root, '.husky/commit-msg'), '#!/bin/sh\npnpm hk commit check "$1"\n');
  mkdirSync(join(r.root, '.git/hooks'), { recursive: true });
  writeFileSync(join(r.root, '.git/hooks/commit-msg'), '#!/bin/sh\nlint "$1"\nhk commit check "$1"\n');
  assert.equal(migrateRelease(r.root).length, 2);
  assert.equal(existsSync(join(r.root, '.husky/commit-msg')), false);
  assert.equal(readFileSync(join(r.root, '.git/hooks/commit-msg'), 'utf8').includes('hk commit check'), false);
  assert.deepEqual(migrateRelease(r.root), []);
});
