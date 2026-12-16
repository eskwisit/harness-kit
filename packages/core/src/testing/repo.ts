import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { detect, type Profile } from '../profile.ts';

const scratch = mkdtempSync(join(tmpdir(), 'hk-tests-'));
process.env['TMPDIR'] = scratch;
process.on('exit', () => rmSync(scratch, { recursive: true, force: true }));

let templateDir: string | undefined;

function template(): string {
  if (templateDir) return templateDir;
  const dir = mkdtempSync(join(scratch, 'template-'));
  const run = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
  run('init', '-q');
  run('config', 'user.email', 't@t');
  run('config', 'user.name', 't');
  run('config', 'commit.gpgsign', 'false');
  writeFileSync(join(dir, 'package.json'), '{"name":"demo"}\n');
  run('add', '-A');
  run('commit', '-qm', 'chore: init');
  templateDir = dir;
  return dir;
}

/**
 * Makes a git repo with one commit in the temporary folder of the test process. The folder is deleted when the process stops.
 * @param files The files of the first commit, by path.
 * @returns The repo root, a function that writes files and a function that makes a profile.
 */
export function repo(files: Record<string, string> = {}): { root: string; write: (f: Record<string, string>) => void; profile: (p?: Partial<Profile>) => Profile } {
  const root = mkdtempSync(join(scratch, 'repo-'));
  cpSync(template(), root, { recursive: true });
  const write = (f: Record<string, string>) => {
    for (const [path, text] of Object.entries(f)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
  };
  if (Object.keys(files).length > 0) {
    write(files);
    const run = (...args: string[]) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });
    run('add', '-A');
    run('commit', '-q', '--amend', '-m', 'chore: init');
  }
  return { root, write, profile: (p = {}) => ({ ...detect(root), ...p }) };
}

/**
 * Turns a test repo into a colocated jj repo with a fixed author.
 * @param root The test repo.
 * @returns Nothing.
 */
export function colocate(root: string): void {
  process.env['JJ_USER'] = 't';
  process.env['JJ_EMAIL'] = 't@t';
  execFileSync('jj', ['git', 'init', '--colocate'], { cwd: root, stdio: 'ignore' });
}
