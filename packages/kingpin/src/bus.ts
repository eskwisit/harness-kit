import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { git } from '@eskwisit/core';
import { hkDir } from './store.ts';

/** One message between sessions. `to` is a session name or `all`. */
export type Message = { at: string; from: string; to: string; text: string };

/** The maximum length of one message, in characters. */
export const MAX_TEXT = 600;

/** The maximum length of the messages that one delivery gives to a session, in characters: about 300 tokens. */
export const MAX_INBOX = 1200;

const busDir = (root: string) => join(hkDir(root), 'bus');
const logFile = (root: string) => join(busDir(root), 'log.jsonl');
const cursorFile = (root: string, name: string) => join(busDir(root), 'cursors', name.replace(/[^\w.-]/g, '_'));

/**
 * Gives the name of this session: HK_SESSION, else the branch of the worktree.
 * @param root - The worktree root.
 * @returns The session name.
 */
export function me(root: string): string {
  return process.env['HK_SESSION'] || git(root, ['rev-parse', '--abbrev-ref', 'HEAD']);
}

/**
 * Reads all the messages of the bus, oldest first. All the worktrees of a repo share one bus.
 * @param root - A worktree root.
 * @returns The messages.
 */
export function messages(root: string): Message[] {
  const file = logFile(root);
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Message);
}

/**
 * Sends one message. A long text is cut at MAX_TEXT characters.
 * @param root - A worktree root.
 * @param from - The name of the sender.
 * @param to - The session name of the receiver, or `all`.
 * @param text - The message.
 * @returns The message as written.
 */
export function post(root: string, from: string, to: string, text: string): Message {
  const msg: Message = { at: new Date().toISOString(), from, to, text: text.trim().slice(0, MAX_TEXT) };
  mkdirSync(busDir(root), { recursive: true });
  appendFileSync(logFile(root), `${JSON.stringify(msg)}\n`);
  return msg;
}

const forMe = (m: Message, name: string) => m.to === name || (m.to === 'all' && m.from !== name);

/**
 * Gives the new messages for a session and marks them as read. It stops before the message that goes over the limit.
 * @param root - A worktree root.
 * @param name - The session name.
 * @param max - The maximum length of the messages, in characters.
 * @returns The new messages, oldest first.
 */
export function take(root: string, name: string, max = Infinity): Message[] {
  const all = messages(root);
  const file = cursorFile(root, name);
  let cursor = existsSync(file) ? Number(readFileSync(file, 'utf8')) : 0;
  const out: Message[] = [];
  let used = 0;
  for (; cursor < all.length; cursor++) {
    const m = all[cursor]!;
    if (!forMe(m, name)) continue;
    if (out.length && used + m.text.length > max) break;
    out.push(m);
    used += m.text.length;
  }
  mkdirSync(join(busDir(root), 'cursors'), { recursive: true });
  writeFileSync(file, String(cursor));
  return out;
}

/**
 * Gives the names of the sessions that used the bus.
 * @param root - A worktree root.
 * @returns The names, sorted.
 */
export function sessions(root: string): string[] {
  const dir = join(busDir(root), 'cursors');
  const readers = existsSync(dir) ? readdirSync(dir) : [];
  return [...new Set([...readers, ...messages(root).flatMap((m) => [m.from, m.to])])].filter((n) => n !== 'all').sort();
}

/**
 * Gives the new messages for this session as context text, at most MAX_INBOX characters, and marks them as read.
 * @param root - The worktree root.
 * @returns The text, or an empty string when there is no new message.
 */
export function inbox(root: string): string {
  const list = take(root, me(root), MAX_INBOX);
  if (!list.length) return '';
  const lines = list.map((m) => `- ${m.from}${m.to === 'all' ? ' (to all)' : ''}: ${m.text}`);
  return `Messages from other sessions. Send a reply with: hk bus post <name> "<text>"\n${lines.join('\n')}`;
}
