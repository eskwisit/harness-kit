/** The steps of a {@link pool}. `pick` gives the items to start next, `work` runs one item, and `settle` handles one item when its work ends, with the items that still run. */
export type PoolSteps<T> = {
  pick: (running: T[]) => T[];
  work: (item: T) => Promise<unknown>;
  settle: (item: T, running: T[]) => Promise<boolean>;
};

/**
 * Runs items in a pool: a new item starts when a running item ends, not when a full wave ends.
 * When `settle` gives false, the pool waits for the running items and then stops.
 * @param steps - The pick, work and settle steps.
 * @returns True when no item is left to start, false when `settle` stopped the pool.
 */
export async function pool<T>(steps: PoolSteps<T>): Promise<boolean> {
  const running = new Map<T, Promise<T>>();
  for (;;) {
    for (const item of steps.pick([...running.keys()])) running.set(item, steps.work(item).then(() => item));
    if (!running.size) return true;
    const item = await Promise.race(running.values());
    running.delete(item);
    if (!(await steps.settle(item, [...running.keys()]))) {
      await Promise.all(running.values());
      return false;
    }
  }
}
