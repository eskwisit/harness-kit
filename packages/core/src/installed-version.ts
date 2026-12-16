import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const cache = new Map<string, string | undefined>();

const readJson = (file: string): Record<string, unknown> | undefined =>
  existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>) : undefined;

function installedFile(root: string, name: string): string | undefined {
  const direct = join(root, 'node_modules', name, 'package.json');
  if (existsSync(direct)) return direct;
  try {
    return createRequire(join(root, 'package.json')).resolve(`${name}/package.json`);
  } catch {
    return undefined;
  }
}

function declared(root: string, name: string): string | undefined {
  const pkg = readJson(join(root, 'package.json')) as Record<string, Record<string, string> | undefined> | undefined;
  const range = pkg?.['dependencies']?.[name] ?? pkg?.['devDependencies']?.[name];
  return range?.trim().match(/^[\^~><=v\s]*(\d+(?:\.\d+){0,2})/)?.[1];
}

function find(root: string, name: string): string | undefined {
  const file = installedFile(root, name);
  const version = file ? readJson(file)?.['version'] : undefined;
  return typeof version === 'string' ? version : declared(root, name);
}

/**
 * Gives the version of a package in a repo: the installed version, else the lower bound of the range in package.json.
 * @param root - The repo root.
 * @param name - The package name.
 * @returns The version, or undefined when it is not known (not installed, `workspace:`, `*`, `latest` or a tag).
 */
export function installedVersion(root: string, name: string): string | undefined {
  const key = `${root}\0${name}`;
  if (!cache.has(key)) cache.set(key, find(root, name));
  return cache.get(key);
}
