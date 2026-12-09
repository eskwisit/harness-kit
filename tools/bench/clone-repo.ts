import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { linkModules } from '@eskwisit/superagent';
import { BASE } from './prepare-repo.ts';

/**
 * Makes a clone of harness-kit at an old commit, with the node_modules of the main checkout.
 * Arms without hk lose AGENTS.md and CLAUDE.md. All arms get unsigned commits. The setup is one commit with the tag {@link BASE}.
 * @param root - The root of harness-kit.
 * @param base - The commit of the task.
 * @param arm - The benchmark arm.
 * @returns The clone folder.
 */
export function cloneRepo(root: string, base: string, arm: string): string {
  const dir = mkdtempSync(join(tmpdir(), `hk-bench-${arm}-`));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['clone', '-q', '--no-checkout', root, dir], { stdio: 'ignore' });
  git('checkout', '-q', '--detach', base);
  git('config', 'user.name', 'bench');
  git('config', 'user.email', 'bench@localhost');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'tag.gpgsign', 'false');
  linkModules(root, dir);
  const profile = join(dir, 'harness.json');
  if (existsSync(profile)) {
    const p = JSON.parse(readFileSync(profile, 'utf8')) as { commit?: Record<string, unknown> };
    writeFileSync(profile, `${JSON.stringify({ ...p, commit: { ...p.commit, sign: false } }, null, 2)}\n`);
  }
  if (!arm.includes('B') && !arm.includes('S')) for (const f of ['AGENTS.md', 'CLAUDE.md']) rmSync(join(dir, f), { force: true });
  git('add', '-A');
  git('commit', '-qm', 'chore: prepare the benchmark');
  git('tag', BASE);
  return dir;
}
