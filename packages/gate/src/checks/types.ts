import type { Snapshot } from '@eskwisit/harness';
import type { Profile } from '@eskwisit/harness';

export type Finding = { check: string; file: string; line?: number; message: string };

export type CheckInput = {
  profile: Profile;
  snap: Snapshot;
  read: (path: string) => string;
  list: (dir: string) => string[];
  role?: string;
  allow?: string[];
};

export type Check = (input: CheckInput) => Finding[];

export const finding = (check: string, file: string, message: string, line?: number): Finding =>
  line === undefined ? { check, file, message } : { check, file, line, message };

export const live = (input: CheckInput) => input.snap.changes.filter((c) => c.status !== 'D');
