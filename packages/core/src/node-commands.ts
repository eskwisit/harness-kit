import { existsSync, globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The facts about a Node repo that its commands come from. */
export type NodeRepo = { root: string; workspace: string; pm: string; scripts: Record<string, string>; deps: Set<string> };

function nxCommands(run: string): Record<string, string> {
  const affected = (t: string) => `${run} nx affected -t ${t} --base={base}`;
  return { lint: affected('lint'), test: affected('test'), build: affected('build') };
}

function cliCommands(run: string): Record<string, string> {
  return { lint: `${run} ng lint`, test: `${run} ng test --watch=false --browsers=ChromeHeadless`, build: `${run} ng build` };
}

function toolCommands(repo: NodeRepo, run: string): Record<string, string> {
  const has = (d: string) => repo.deps.has(d);
  const eslint = has('eslint') && globSync('{eslint.config.*,.eslintrc*}', { cwd: repo.root }).length > 0;
  const lint = has('@biomejs/biome') ? `${run} biome check .` : eslint ? `${run} eslint .` : has('typescript') && existsSync(join(repo.root, 'tsconfig.json')) ? `${run} tsc --noEmit` : '';
  const test = has('vitest') ? `${run} vitest run` : has('jest') ? `${run} jest` : '';
  return Object.fromEntries(Object.entries({ lint, test }).filter(([, v]) => v));
}

function scriptCommands(repo: NodeRepo): Record<string, string> {
  const names: [string, string[]][] = [['lint', ['lint', 'typecheck']], ['test', ['test']], ['build', ['build']]];
  return Object.fromEntries(names.flatMap(([key, options]) => options.filter((o) => repo.scripts[o]).slice(0, 1).map((o) => [key, `${repo.pm} run ${o}`])));
}

function hasConfig(root: string, tool: string): boolean {
  if (globSync(`{.${tool}rc*,${tool}.config.*}`, { cwd: root }).length > 0) return true;
  const pkg = join(root, 'package.json');
  return existsSync(pkg) && tool in (JSON.parse(readFileSync(pkg, 'utf8')) as object);
}

function stylelint(root: string, run: string): string {
  const gitignore = existsSync(join(root, '.gitignore')) && !existsSync(join(root, '.stylelintignore'));
  return `${run} stylelint "**/*.{css,scss}"${gitignore ? ' --ignore-path .gitignore' : ''}`;
}

function styleCommands(repo: NodeRepo, run: string): Record<string, string> {
  const has = (tool: string) => repo.deps.has(tool) && hasConfig(repo.root, tool);
  const format = repo.workspace === 'nx' ? `${run} nx format:check --base={base}` : `${run} prettier --check .`;
  return { ...(has('prettier') ? { format } : {}), ...(has('stylelint') ? { style: stylelint(repo.root, run) } : {}) };
}

/**
 * Gives the format, style, lint, test and build commands of a Node repo: the Nx or Angular CLI targets, else the package.json scripts, else the commands of the known tools.
 * The format and style commands use Prettier and Stylelint only when the repo has their config.
 * @param repo - The facts about the repo.
 * @returns The commands, by key.
 */
export function nodeCommands(repo: NodeRepo): Record<string, string> {
  const run = repo.pm === 'npm' ? 'npx' : repo.pm;
  const style = styleCommands(repo, run);
  if (repo.workspace === 'nx') return { ...style, ...nxCommands(run) };
  if (repo.workspace === 'angular-cli') return { ...style, ...cliCommands(run) };
  return { ...style, ...toolCommands(repo, run), ...scriptCommands(repo) };
}
