import { matchesGlob } from 'node:path';
import { attachHead, fileset, git, gitRaw, jj, jjSigning, usesJj } from '@eskwisit/core';
import type { Profile } from '@eskwisit/core';
import { defaultLexicon, rejection, SOFTWARE_TERMS } from '@eskwisit/ste';
import { commitlint, hasCommitlint } from './commitlint.ts';
import { sortGroups } from './order.ts';

const HEADER = /^(?<type>[a-z]+)(?:\((?<scope>[a-z0-9,-]+)\))?(?<bang>!)?: (?<summary>.+)$/;
const AI = /\b(claude|anthropic|openai|chatgpt|gpt-?\d|copilot|ai[- ](generated|assisted)|generated (with|by)|co-authored-by|pi-desktop)\b|🤖/i;
const IMPERATIVE_ED_ING = new Set(['seed', 'embed', 'feed', 'proceed', 'need', 'bring', 'string', 'ring', 'shed', 'bleed', 'breed', 'speed', 'succeed', 'exceed']);
const MAX_HEADER = 72;

export function clean(message: string): string {
  return message
    .split('\n')
    .filter((l) => !l.startsWith('#'))
    .join('\n')
    .trim();
}

/**
 * Checks a commit message. With a commitlint config in the repo, commitlint checks the format.
 * Without one, the Conventional Commits and Angular rules apply, with a header of 72 characters or fewer.
 * The STE and AI rules apply in the two cases.
 * @param message - The commit message.
 * @param profile - The repo profile.
 * @returns The errors, or an empty list.
 */
export function validate(message: string, profile: Profile): string[] {
  const text = clean(message);
  const header = text.split('\n')[0] ?? '';
  const ai = AI.test(text) ? ['do not mention AI tools or AI authorship'] : [];
  if (hasCommitlint(profile.root)) {
    const summary = HEADER.exec(header)?.groups?.['summary'] ?? header;
    return [...commitlint(profile.root, text), ...ai, ...steErrors(summary, profile)];
  }
  return [...ai, ...defaultErrors(text, profile)];
}

function defaultErrors(text: string, profile: Profile): string[] {
  const [header = '', ...rest] = text.split('\n');
  const errors: string[] = [];
  if (rest.length && rest[0]?.trim()) errors.push('put a blank line between the header and the body');
  if (rest.some((l) => l.length > 100)) errors.push('body lines must have 100 characters or fewer');
  const m = HEADER.exec(header);
  if (!m?.groups) return [...errors, 'format: <type>(<scope>)!: <summary>'];
  const { type = '', scope, summary = '' } = m.groups;
  if (!profile.commit.types.includes(type)) errors.push(`type "${type}" not in: ${profile.commit.types.join(', ')}`);
  const scopes = scope?.split(',') ?? [];
  const bad = scopes.filter((s) => profile.commit.scopes.length && !profile.commit.scopes.includes(s));
  if (bad.length) errors.push(`scope "${bad.join(',')}" not in: ${profile.commit.scopes.join(', ')}`);
  if (header.length > MAX_HEADER) errors.push(`header has ${header.length} characters, max ${MAX_HEADER}`);
  return [...errors, ...styleErrors(summary), ...steErrors(summary, profile)];
}

function styleErrors(summary: string): string[] {
  const errors: string[] = [];
  const first = summary.split(/\s+/)[0] ?? '';
  if (/^[A-Z]/.test(summary)) errors.push('start the summary with a lowercase letter');
  if (/[.!]$/.test(summary)) errors.push('do not end the summary with a period');
  if ((/(ed|ing)$/.test(first) && !IMPERATIVE_ED_ING.has(first)) || isThirdPerson(first)) errors.push(`use the imperative: "${first}" -> base form`);
  return errors;
}

function steErrors(summary: string, profile: Profile): string[] {
  const errors: string[] = [];
  const lex = defaultLexicon((profile.ste as { dictionary?: string }).dictionary);
  const terms = new Set([...SOFTWARE_TERMS, ...profile.ste.terms.map((t) => t.toLowerCase())]);
  const list = summary.toLowerCase().match(/[a-z][a-z'-]*/g) ?? [];
  list.forEach((w, i) => {
    const alt = lex && !terms.has(w) ? rejection(lex, w, list[i - 1]) : null;
    if (alt) errors.push(`"${w}" is not STE, use: ${alt.join(', ') || 'an approved word'}`);
  });
  return errors;
}

const NOT_VERB_S = /(ss|us|is|as)$/;

function isThirdPerson(word: string): boolean {
  return word.length > 3 && word.endsWith('s') && !NOT_VERB_S.test(word);
}

export type Group = { scope: string; files: string[] };

export function scopeOf(path: string, profile: Profile): string {
  const map = profile.commit.map ?? {};
  for (const [glob, scope] of Object.entries(map)) if (matchesGlob(path, glob)) return scope;
  if (/(^|\/)(pnpm-lock\.yaml|package-lock\.json|pnpm-workspace\.yaml)$/.test(path)) return 'deps';
  const top = /^(apps|libraries|libs|packages|projects|tools)\/([^/]+)\//.exec(path);
  if (top?.[1] === 'tools') return 'tools';
  return top?.[2] ?? 'workspace';
}

export function plan(profile: Profile): Group[] {
  const parts = gitRaw(profile.root, ['status', '--porcelain', '-z', '--untracked-files=all']).split('\0').filter(Boolean);
  const files: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    files.push(parts[i]!.slice(3));
    if (/^[RC]/.test(parts[i]!)) i++;
  }
  const groups = new Map<string, string[]>();
  for (const f of files) groups.set(scopeOf(f, profile), [...(groups.get(scopeOf(f, profile)) ?? []), f]);
  return sortGroups([...groups].map(([scope, list]) => ({ scope, files: list.sort() })), profile.commit.order);
}

export function commit(profile: Profile, message: string, paths: string[]): string {
  const errors = validate(message, profile);
  if (errors.length) throw new Error(errors.join('\n'));
  if (!paths.length) throw new Error('give the paths of this commit after --');
  const sign = profile.commit.sign !== false;
  try {
    return usesJj(profile) ? jjCommit(profile.root, clean(message), paths, sign) : gitCommit(profile.root, clean(message), paths, sign);
  } catch (e) {
    if (sign && /sign|gpg/i.test(String(e))) throw new Error(`the commit was not signed. Set up a gpg key for git (user.signingkey, gpg.program).\n${String(e)}`, { cause: e });
    throw e;
  }
}

function gitCommit(root: string, message: string, paths: string[], sign: boolean): string {
  const list = (args: string[]) => gitRaw(root, ['ls-files', '-z', ...args, '--', ...paths]).split('\0').filter(Boolean);
  const tracked = list(['--cached']);
  const untracked = list(['--others', '--exclude-standard']);
  if (!tracked.length && !untracked.length) throw new Error(`no change in: ${paths.join(', ')}`);
  if (tracked.length) git(root, ['--literal-pathspecs', 'add', '-u', '--', ...tracked]);
  if (untracked.length) git(root, ['--literal-pathspecs', 'add', '--', ...untracked]);
  const staged = git(root, ['diff', '--cached', '--name-only']).split('\n').filter(Boolean);
  const extra = staged.filter((f) => !paths.some((p) => f === p || f.startsWith(p.replace(/\/?$/, '/'))));
  if (extra.length) throw new Error(`staged files outside this commit: ${extra.join(', ')}. Unstage them first.`);
  git(root, ['commit', ...(sign ? ['-S'] : []), '-m', message]);
  return git(root, ['log', '--oneline', '-1']);
}

function jjCommit(root: string, message: string, paths: string[], sign: boolean): string {
  const set = fileset(paths);
  if (!jj(root, ['diff', '--name-only', '-r', '@', set])) throw new Error(`no change in: ${paths.join(', ')}`);
  jj(root, [...(sign ? jjSigning(root) : []), 'commit', '-m', message, set]);
  const line = jj(root, ['log', '--no-graph', '-r', '@-', '-T', 'change_id.short() ++ " " ++ description.first_line()']);
  attachHead(root);
  return line;
}
