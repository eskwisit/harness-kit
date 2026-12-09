import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareVersions, fixedVersion } from '../fixed-version.ts';

test('compareVersions compares each semver part as a number', () => {
  assert.ok(compareVersions('0.10.0', '0.9.9') > 0);
  assert.equal(compareVersions('1.2.3', '1.2.3-rc.1'), 0);
});

test('a fixed release needs one version above each version on disk', () => {
  assert.equal(fixedVersion(['0.6.0', '0.6.0']), null);
  assert.equal(fixedVersion(['0.6.0', '0.6.0'], 'minor'), null);
  assert.match(fixedVersion(['0.2.11', '0.5.0']) ?? '', /different versions.*above 0\.5\.0/);
  assert.match(fixedVersion(['0.2.11', '0.5.0'], 'minor') ?? '', /different versions/);
  assert.match(fixedVersion(['0.2.11', '0.5.0'], '0.5.0') ?? '', /must be above 0\.5\.0/);
  assert.equal(fixedVersion(['0.2.11', '0.5.0'], '0.6.0'), null);
});
