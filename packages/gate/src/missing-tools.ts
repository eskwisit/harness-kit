import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { installCommand } from '@eskwisit/core';

const RUNNERS = new Set(['pnpm', 'npx', 'yarn', 'bun', 'bunx', 'npm', 'exec', 'dlx', 'x']);
const PACKAGES: Record<string, string> = { tsc: 'typescript', ng: '@angular/cli', biome: '@biomejs/biome' };

type Declared = { tool: string; manifest: string; root: string };

function toolOf(cmd: string): string | null {
  const tokens = cmd.trim().split(/\s+/);
  let i = 0;
  while (i < tokens.length && RUNNERS.has(tokens[i]!)) i++;
  if (i > 0 && tokens[i] === 'run') return null;
  const tool = tokens[i];
  return tool && !tool.startsWith('-') && /^[\w@./-]+$/.test(tool) ? tool : null;
}

function declaredIn(dir: string, name: string): string | null {
  const file = join(dir, 'package.json');
  if (!existsSync(file)) return null;
  try {
    const pkg = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Record<string, string> | undefined>;
    return ['dependencies', 'devDependencies', 'optionalDependencies'].some((k) => pkg[k]?.[name]) ? file : null;
  } catch {
    return null;
  }
}

function declared(cwd: string, cmd: string): Declared | null {
  const tool = toolOf(cmd);
  if (!tool) return null;
  const name = PACKAGES[tool] ?? tool;
  for (let dir = resolve(cwd); ; dir = dirname(dir)) {
    const manifest = declaredIn(dir, name);
    if (manifest) return { tool, manifest, root: dir };
    if (dirname(dir) === dir) return null;
  }
}

function upwards(cwd: string, rel: string): boolean {
  for (let dir = resolve(cwd); ; dir = dirname(dir)) {
    if (existsSync(join(dir, rel))) return true;
    if (dirname(dir) === dir) return false;
  }
}

const isPnp = (cwd: string): boolean => upwards(cwd, '.pnp.cjs') || upwards(cwd, '.pnp.loader.mjs');

/**
 * Checks that node_modules exists when a command uses a tool that the package.json declares.
 * @param cwd The folder that the commands run in.
 * @param cmds The commands.
 * @returns One message for all commands, or null when node_modules exists or no command uses a declared tool.
 */
export function missingModules(cwd: string, cmds: string[]): string | null {
  const first = cmds.map((cmd) => declared(cwd, cmd)).find((d) => d !== null);
  if (!first || isPnp(cwd) || upwards(cwd, 'node_modules')) return null;
  return `node_modules is missing (tools declared in ${first.manifest}). Run: ${installCommand(first.root)}`;
}

/**
 * Checks that the tool of a command is installed when the package.json declares it.
 * @param cwd The folder that the command runs in.
 * @param cmd The command.
 * @returns The message, or null when the tool is installed or not declared.
 */
export function missingTool(cwd: string, cmd: string): string | null {
  const d = declared(cwd, cmd);
  if (!d || isPnp(cwd) || upwards(cwd, join('node_modules', '.bin', d.tool))) return null;
  return `${d.tool} is not installed (declared in ${d.manifest}). Run: ${installCommand(d.root)}`;
}
