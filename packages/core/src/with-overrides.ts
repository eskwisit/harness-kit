import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Rule } from './rules.ts';

const LINE = /^- ([a-z0-9][\w.-]*): (.+?)(?: \(\d{4}-\d{2}-\d{2}(?:, seen \d+)?\))?$/;

function scopesOf(path: string): string[] {
  const parts = dirname(path).split('/').filter((p) => p && p !== '.');
  return ['', ...parts.map((_, i) => parts.slice(0, i + 1).join('/'))];
}

function readFolder(root: string, scope: string): Map<string, string> {
  const file = join(root, '.agents/notes', scope, 'rules.md');
  const found = new Map<string, string>();
  if (!existsSync(file)) return found;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = LINE.exec(line.trim());
    if (m?.[1] && m[2]) found.set(m[1], m[2]);
  }
  return found;
}

function ruleOverrides(root: string, paths: string[]): Map<string, string> {
  const out = new Map<string, string>();
  const depthOf = new Map<string, number>();
  for (const path of paths.length ? paths : ['x']) {
    scopesOf(path).forEach((scope, depth) => {
      for (const [id, text] of readFolder(root, scope)) {
        if (depth < (depthOf.get(id) ?? -1)) continue;
        depthOf.set(id, depth);
        out.set(id, text);
      }
    });
  }
  return out;
}

/**
 * Applies the rule overrides of the notes tree.
 * @param rules - The rules.
 * @param root - The repo root.
 * @param paths - The files of the task.
 * @returns The rules with the replaced texts, with no rule that an override turned off.
 */
export function withOverrides(rules: Rule[], root: string, paths: string[]): Rule[] {
  const overrides = ruleOverrides(root, paths);
  return rules.flatMap((r) => {
    const text = overrides.get(r.id);
    if (text === undefined) return [r];
    return text.toLowerCase() === 'off' ? [] : [{ ...r, text }];
  });
}
