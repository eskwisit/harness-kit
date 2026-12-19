import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type Target = string | { 'hk-source'?: string; default?: string };
type Manifest = { exports?: Record<string, Target>; bin?: Record<string, string>; publishConfig?: { bin?: Record<string, string> } };

const root = process.cwd();
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as Manifest;
const entries = new Map<string, string>();

const toEntry = (out: string) => out.replace(/^\.?\/?dist\//, '').replace(/\.js$/, '');
const toSource = (out: string) => `src/${toEntry(out)}.ts`;

for (const target of Object.values(manifest.exports ?? {})) {
  if (typeof target === 'string' || !target.default) continue;
  entries.set(toEntry(target.default), target['hk-source'] ?? toSource(target.default));
}
for (const out of Object.values(manifest.publishConfig?.bin ?? manifest.bin ?? {})) entries.set(toEntry(out), toSource(out));

await build({
  absWorkingDir: root,
  entryPoints: Object.fromEntries(entries),
  outdir: 'dist',
  bundle: true,
  splitting: true,
  format: 'esm',
  platform: 'node',
  target: 'node24',
  packages: 'external',
  chunkNames: 'chunks/[name]-[hash]',
  logLevel: 'warning',
});
