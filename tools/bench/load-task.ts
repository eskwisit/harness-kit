import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** One benchmark task. Without `base`, the task runs in the fixture library. With `base`, it runs in a clone of harness-kit at that commit. */
export type Task = {
  name: string;
  dir: string;
  prompt: string;
  base?: string;
  hiddenTo: string;
  run: string;
  lint?: string;
  test?: string;
};

/**
 * Reads a task from its folder in `tasks/`.
 * @param tasksDir - The folder of the tasks.
 * @param name - The task name.
 * @returns The task, with the default paths and commands of the fixture.
 */
export function loadTask(tasksDir: string, name: string): Task {
  const dir = join(tasksDir, name);
  const raw = JSON.parse(readFileSync(join(dir, 'task.json'), 'utf8')) as Partial<Task>;
  if (!raw.prompt) throw new Error(`${name}: task.json has no prompt`);
  return { hiddenTo: 'test/hidden/task.test.ts', run: 'node --test test/hidden/task.test.ts', ...raw, name, dir, prompt: raw.prompt };
}
