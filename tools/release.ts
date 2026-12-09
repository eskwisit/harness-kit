import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { releaseVersion } from 'nx/release';
import { renderChangelog, type Released } from './changelog.ts';
import { compareVersions, fixedVersion } from './fixed-version.ts';
import { readReleases } from './read-releases.ts';

const root = join(import.meta.dirname, '..');
const { values } = parseArgs({ options: { 'dry-run': { type: 'boolean' }, bump: { type: 'string' }, changelog: { type: 'boolean' } } });
const dryRun = !!values['dry-run'];
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const file = join(root, 'CHANGELOG.md');

if (values.changelog) {
  writeFileSync(file, renderChangelog(readReleases(root)));
  console.log('wrote CHANGELOG.md from the tags');
  process.exit(0);
}

if (!dryRun && git('status', '--porcelain')) throw new Error('commit or stash your changes first');

const manifests = readdirSync(join(root, 'packages')).map((d) => join(root, 'packages', d, 'package.json')).filter((f) => existsSync(f));
const disk = manifests.map((f) => (JSON.parse(readFileSync(f, 'utf8')) as { version: string }).version);
const problem = fixedVersion(disk, values.bump);
if (problem) throw new Error(problem);

const { projectsVersionData } = await releaseVersion({ dryRun, specifier: values.bump, gitCommit: false, gitTag: false, stageChanges: false, verbose: false });
const released: Released[] = Object.entries(projectsVersionData).flatMap(([name, v]) => (v.newVersion ? [{ name, version: v.newVersion }] : []));
const version = released[0]?.version ?? '';
if (released.some((p) => p.version !== version || disk.some((d) => compareVersions(p.version, d) <= 0))) throw new Error(`nx gave versions that are not one version above ${disk.join(', ')}`);

if (!released.length) {
  console.log('no package to release');
  process.exit(0);
}

const changelog = renderChangelog(readReleases(root, { day: new Date().toISOString().slice(0, 10), packages: released }));

if (dryRun) {
  console.log(changelog);
  process.exit(0);
}

writeFileSync(file, changelog);
git('add', '-A');
git('commit', '--gpg-sign', '-m', 'chore(release): publish the new versions');
for (const p of released) git('tag', `${p.name}@${p.version}`);
git('tag', `v${version}`);
console.log(`released v${version} of ${released.length} packages. Run: git push origin main --tags`);
