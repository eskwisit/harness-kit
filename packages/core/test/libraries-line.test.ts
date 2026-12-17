import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { librariesLine } from '../src/libraries-line.ts';

test('should list every direct dependency sorted without @types', () => {
  const root = mkdtempSync(join(tmpdir(), 'hk-lib-'));
  mkdirSync(join(root, 'libs', 'a'), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: { swiper: '1', 'ngx-mask': '1' }, devDependencies: { '@types/node': '1' } }));
  writeFileSync(join(root, 'libs', 'a', 'package.json'), JSON.stringify({ peerDependencies: { 'ngx-echarts': '1', swiper: '1' } }));
  assert.equal(librariesLine(root), 'Libraries: ngx-echarts, ngx-mask, swiper');
});

test('should give an empty line without package.json', () => {
  assert.equal(librariesLine(mkdtempSync(join(tmpdir(), 'hk-lib-'))), '');
});
