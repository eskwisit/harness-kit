import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inRange } from '../src/in-range.ts';
import { installedVersion } from '../src/installed-version.ts';
import { repo } from '../src/testing/repo.ts';

test('installedVersion reads node_modules first, scoped names too', () => {
  const r = repo({
    'package.json': JSON.stringify({ dependencies: { '@angular/core': '^15.0.0' } }),
    'node_modules/@angular/core/package.json': JSON.stringify({ version: '16.2.1' }),
  });
  assert.equal(installedVersion(r.root, '@angular/core'), '16.2.1');
});

test('installedVersion falls back to the lower bound of the declared range', () => {
  const r = repo({ 'package.json': JSON.stringify({ dependencies: { a: '^17.3.0' }, devDependencies: { b: '>=18' } }) });
  assert.equal(installedVersion(r.root, 'a'), '17.3.0');
  assert.equal(installedVersion(r.root, 'b'), '18');
});

test('installedVersion is undefined for workspace, star, latest and missing', () => {
  const r = repo({ 'package.json': JSON.stringify({ dependencies: { a: 'workspace:*', b: '*', c: 'latest', d: 'next' } }) });
  for (const n of ['a', 'b', 'c', 'd', 'e']) assert.equal(installedVersion(r.root, n), undefined);
});

test('inRange treats since as inclusive and until as exclusive', () => {
  assert.equal(inRange('17.3.0', '17.3'), true);
  assert.equal(inRange('17.2.9', '17.3'), false);
  assert.equal(inRange('19.0.0', '14', '19'), false);
  assert.equal(inRange('18.2.1', '14', '19'), true);
  assert.equal(inRange('20.0.0-rc.1', '20'), true);
  assert.equal(inRange('3'), true);
});
