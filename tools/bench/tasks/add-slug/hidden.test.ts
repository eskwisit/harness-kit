import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as lib from '../../src/index.ts';

const slugify = (lib as Record<string, unknown>)['slugify'] as (text: string) => string;

test('hidden: makes slugs', () => {
  assert.equal(slugify('Crème Brûlée'), 'creme-brulee');
  assert.equal(slugify('  Hello,   World!  '), 'hello-world');
  assert.equal(slugify('ÄÖÜ ñ ç'), 'aou-n-c');
  assert.equal(slugify('a--b__c'), 'a-b-c');
  assert.equal(slugify('Version 2.0'), 'version-2-0');
  assert.equal(slugify('---'), '');
  assert.equal(slugify(''), '');
});
