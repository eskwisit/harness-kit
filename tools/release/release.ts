import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { releaseChangelog, releaseVersion } from 'nx/release';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { 'dry-run': { type: 'boolean' }, verbose: { type: 'boolean' } } });
const dryRun = !!values['dry-run'];
const verbose = !!values.verbose;

execFileSync('git', ['fetch', '--tags', '--quiet', 'origin'], { stdio: 'inherit' });

const { workspaceVersion, projectsVersionData, releaseGraph } = await releaseVersion({ specifier: positionals[0], dryRun, verbose });

if (!workspaceVersion) {
  console.log('no package to release');
  process.exit(0);
}

await releaseChangelog({ version: workspaceVersion, versionData: projectsVersionData, releaseGraph, replaceExistingContents: false, dryRun, verbose });

if (!dryRun) {
  const manifests = Object.keys(projectsVersionData).map((name) => `packages/${name.replace('@eskwisit/', '')}/package.json`);
  execFileSync('pnpm', ['hk', 'commit', '--single', '-m', `chore(release): publish version ${workspaceVersion}`, '--', 'CHANGELOG.md', ...manifests], { stdio: 'inherit' });
}
