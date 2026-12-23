import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Profile } from './profile.ts';
import { AGENT_PREFIX, piAgentsDir, piSubagents } from './subagents.ts';

const HK_FILE = /^---\nname: hk-[\w.-]+\ndescription: hk role /;

const read = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8') : null);

const isHkFile = (dir: string, name: string) => name.startsWith(AGENT_PREFIX) && name.endsWith('.md') && HK_FILE.test(read(join(dir, name)) ?? '');

/**
 * Writes the PI-Desktop subagent files of the roles of the repo and removes the hk subagent files of other roles.
 * PI-Desktop reads a limited number of subagents, so the folder keeps only the roles of the current repo. A file without the hk prefix or without the hk text stays.
 * @param profile - The repo profile.
 * @param dir - The folder of the PI-Desktop subagent files. By default, {@link piAgentsDir}. With null, hk writes nothing.
 * @returns The paths of the files that hk wrote or removed.
 */
export function syncPi(profile: Profile, dir: string | null = piAgentsDir()): string[] {
  if (!dir) return [];
  const want = piSubagents(profile);
  const stale = Object.entries(want).filter(([name, text]) => read(join(dir, name)) !== text);
  if (stale.length) mkdirSync(dir, { recursive: true });
  for (const [name, text] of stale) writeFileSync(join(dir, name), text);
  const gone = existsSync(dir) ? readdirSync(dir).filter((name) => !(name in want) && isHkFile(dir, name)) : [];
  for (const name of gone) rmSync(join(dir, name));
  return [...stale.map(([name]) => name), ...gone].map((name) => join(dir, name));
}
