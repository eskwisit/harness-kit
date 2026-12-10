import { readdirSync, readFileSync } from 'node:fs';
import { join, matchesGlob } from 'node:path';
import type { Snapshot } from '@eskwisit/core';
import type { Profile } from '@eskwisit/core';
import { bypass } from './bypass.ts';
import { comments } from './comments.ts';
import { docs } from './docs.ts';
import { limits } from './limits.ts';
import { naming } from './naming.ts';
import { deny, protectedFiles, scope } from './scope.ts';
import { ste } from './ste.ts';
import type { Check, CheckInput, Finding } from './types.ts';

export type { Finding } from './types.ts';

export const CHECKS: Record<string, Check> = { protected: protectedFiles, bypass, comments, docs, limits, naming, ste };

const ADDED_ONLY = new Set(['comments']);

export type RunOptions = { role?: string; scopes?: string[][]; allow?: string[]; deny?: string[]; only?: string[]; extra?: Record<string, Check> };

export function runChecks(profile: Profile, snap: Snapshot, opts: RunOptions = {}): Finding[] {
  const keep = (p: string) => !profile.exclude.some((g) => matchesGlob(p, g));
  const visible = { ...snap, changes: snap.changes.filter((c) => keep(c.path)), added: new Map([...snap.added].filter(([p]) => keep(p))) };
  const input: CheckInput = {
    profile,
    snap: visible,
    role: opts.role,
    allow: opts.allow,
    read: (p) => readFileSync(join(profile.root, p), 'utf8'),
    list: (d) => readdirSync(join(profile.root, d)).map((f) => join(d, f)),
  };
  const all = { ...CHECKS, ...opts.extra };
  const off = new Set(profile.checks.filter((n) => n.startsWith('!')).map((n) => n.slice(1)));
  const names = (opts.only ?? [...new Set([...profile.checks, ...Object.keys(opts.extra ?? {})])]).filter((n) => all[n] && !off.has(n));
  const found = names.flatMap((n) => {
    const ignored = profile.ignore[n] ?? [];
    const out = all[n]!(input).filter((f) => !ignored.some((g) => matchesGlob(f.file, g)));
    return ADDED_ONLY.has(n) ? out.filter((f) => isAdded(visible, f)) : out;
  });
  const denied = opts.deny?.length ? deny(opts.deny, opts.role ?? 'all')(input) : [];
  return [...(opts.scopes ?? []).flatMap((g) => scope(g)(input)), ...denied, ...found];
}

function isAdded(snap: Snapshot, f: Finding): boolean {
  if (f.line === undefined) return true;
  return snap.changes.some((c) => c.path === f.file && c.status === 'A') || (snap.added.get(f.file) ?? []).some((a) => a.line === f.line);
}
