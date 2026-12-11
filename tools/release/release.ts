import { parseArgs } from 'node:util';
import { releaseChangelog, releaseVersion } from 'nx/release';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { 'dry-run': { type: 'boolean' }, verbose: { type: 'boolean' } } });
const dryRun = !!values['dry-run'];
const verbose = !!values.verbose;

const { workspaceVersion, projectsVersionData, releaseGraph } = await releaseVersion({ specifier: positionals[0], dryRun, verbose });

if (!workspaceVersion) {
  console.log('no package to release');
  process.exit(0);
}

await releaseChangelog({ version: workspaceVersion, versionData: projectsVersionData, releaseGraph, replaceExistingContents: true, dryRun, verbose });
