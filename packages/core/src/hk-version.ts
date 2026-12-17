import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Gives the version of the installed hk core package.
 * @returns The version text from the package.json of the package, or an empty text when hk cannot find it.
 */
export function hkVersion(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (;;) {
    const file = join(dir, 'package.json');
    if (existsSync(file)) {
      const pkg = JSON.parse(readFileSync(file, 'utf8')) as { name?: string; version?: string };
      if (pkg.name === '@eskwisit/core') return pkg.version ?? '';
    }
    const up = dirname(dir);
    if (up === dir) return '';
    dir = up;
  }
}
