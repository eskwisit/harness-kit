import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { detect, type Profile } from '../src/profile.ts';

export function repo(files: Record<string, string> = {}): { root: string; write: (f: Record<string, string>) => void; profile: (p?: Partial<Profile>) => Profile } {
  const root = mkdtempSync(join(tmpdir(), 'hk-test-'));
  const run = (...args: string[]) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });
  run('init', '-q');
  run('config', 'user.email', 't@t');
  run('config', 'user.name', 't');
  run('config', 'commit.gpgsign', 'false');
  const write = (f: Record<string, string>) => {
    for (const [path, text] of Object.entries(f)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
  };
  write({ 'package.json': '{"name":"demo"}\n', ...files });
  run('add', '-A');
  run('commit', '-qm', 'chore: init');
  return { root, write, profile: (p = {}) => ({ ...detect(root), ...p }) };
}
