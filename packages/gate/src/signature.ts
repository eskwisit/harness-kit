import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { relPath } from './paths.ts';

/** A failing check: the check name, the normalized first error, and the short hash of both. */
export type Signature = { check: string; text: string; sig: string };

const FILE = /(?:[\w@.~-]*\/)+[\w@.~-]+|[\w-]+\.(?:[cm]?[jt]sx?|json|md|html|s?css|ya?ml|toml)\b/g;
const NOISE = /ELIFECYCLE|^NX\b|^Command failed|^Failed tasks|^Tasks not run|^- @|^>/;
const ERROR_LINE = /\b(?:error|fail(?:ed|ure)?|not ok)\b|✖|✗|\bTS\d{4}\b|\bAssertionError\b/i;
const ESLINT_LINE = /^\s*\d+:\d+\s+(?:error|warning)\s+(.*?)\s{2,}(\S+)\s*$/;

function firstLine(out: string): string {
  const lines = stripVTControlCharacters(out).split('\n').map((l) => l.trim()).filter(Boolean);
  return lines.find((l) => ERROR_LINE.test(l) && !NOISE.test(l) && !/^\S+$/.test(l)) ?? lines[0] ?? '';
}

function clean(line: string): string {
  return line
    .replace(/(['"`])(?:(?!\1).)*\1/g, '$1$1')
    .replace(FILE, '<path>')
    .replace(/:\d+(?::\d+)?/g, '')
    .replace(/\(\d+(?:\.\d+)?m?s\)/g, '')
    .replace(/\b\d+\b/g, 'N')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes the first meaningful error of a failed step: no colors, paths, line numbers, numbers or quoted text. The lint rule id, the TS error code and the test name stay.
 * @param out - The output of the failed step.
 * @returns The normalized error line.
 */
export function normalizeError(out: string): string {
  const line = firstLine(out);
  const lint = ESLINT_LINE.exec(line);
  if (lint) return `${clean(lint[1]!)} ${lint[2]}`;
  const finding = /^\S+?(?::\d+)? ([\w-]+: .*)$/.exec(line);
  return clean(finding ? finding[1]! : line);
}

/**
 * Builds the signature of a failed step.
 * @param check - The name of the step.
 * @param out - The output of the step.
 * @returns The check, the normalized error and the 12 character sha1 hash of `<check>|<normalized>`.
 */
export function signature(check: string, out: string): Signature {
  const text = normalizeError(out);
  return { check, text, sig: createHash('sha1').update(`${check}|${text}`).digest('hex').slice(0, 12) };
}

/**
 * Gives the files of the repo that the output of a failed step names.
 * @param root - The repo root.
 * @param out - The output of the step.
 * @param fallback - The paths to give when the output names no file.
 * @returns The paths relative to the root.
 */
export function failingPaths(root: string, out: string, fallback: string[]): string[] {
  const named = [...stripVTControlCharacters(out).matchAll(FILE)].map((m) => m[0]);
  const found = named.flatMap((n) => (existsSync(resolve(root, n)) ? [relPath(root, n)] : []));
  const paths = [...new Set(found.filter((p): p is string => !!p))];
  return paths.length ? paths : fallback;
}

/**
 * Gives the common folder of some paths.
 * @param paths - The paths relative to the repo root.
 * @returns The folder that holds all of them, or `.` when they share none.
 */
export function commonFolder(paths: string[]): string {
  const parts = paths.map((p) => dirname(p).split('/').filter((seg) => seg && seg !== '.'));
  const common: string[] = [];
  for (const [i, seg] of (parts[0] ?? []).entries()) {
    if (!parts.every((p) => p[i] === seg)) break;
    common.push(seg);
  }
  return common.join('/') || '.';
}
