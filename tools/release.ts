import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { releaseChangelog, releaseVersion } from 'nx/release';
import { prependEntry, rootEntry, type Released } from './changelog.ts';

const root = join(import.meta.dirname, '..');
const dryRun = process.argv.includes('--dry-run');
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

if (!dryRun && git('status', '--porcelain')) throw new Error('commit or stash your changes first');

const { projectsVersionData, releaseGraph } = await releaseVersion({ dryRun, gitCommit: false, gitTag: false, stageChanges: false, verbose: false });
const released: Released[] = Object.entries(projectsVersionData).flatMap(([name, v]) => (v.newVersion ? [{ name, version: v.newVersion }] : []));

if (!released.length) {
  console.log('no package to release');
  process.exit(0);
}

const { projectChangelogs = {} } = await releaseChangelog({ dryRun, versionData: projectsVersionData, releaseGraph, gitCommit: false, gitTag: false, stageChanges: false });
const entry = rootEntry(new Date().toISOString().slice(0, 10), released, released.map((p) => projectChangelogs[p.name]?.contents ?? ''));
const file = join(root, 'CHANGELOG.md');

if (dryRun) {
  console.log(entry);
  process.exit(0);
}

writeFileSync(file, prependEntry(existsSync(file) ? readFileSync(file, 'utf8') : '', entry));
git('add', '-A');
git('commit', '--gpg-sign', '-m', 'chore(release): publish the new versions');
for (const p of released) git('tag', `${p.name}@${p.version}`);
console.log(`released ${released.map((p) => `${p.name}@${p.version}`).join(', ')}. Run: git push origin main --tags`);
