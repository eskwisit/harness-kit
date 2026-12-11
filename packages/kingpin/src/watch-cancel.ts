import { get } from './store.ts';

/** The watch of one ticket: `signal` aborts when `hk ticket cancel` marks the ticket, and `stop` ends the watch. */
export type CancelWatch = { signal: AbortSignal; stop: () => void };

/**
 * Watches the status of a ticket while its worker runs. `hk ticket cancel` runs in an other process, so the watch reads the ticket file.
 * @param root - The main checkout.
 * @param id - The ticket id.
 * @param everyMs - The time between two reads.
 * @returns The watch.
 */
export function watchCancel(root: string, id: string, everyMs = 1000): CancelWatch {
  const controller = new AbortController();
  const timer = setInterval(() => {
    if (get(root, id).status === 'cancelled') controller.abort();
  }, everyMs);
  timer.unref();
  return { signal: controller.signal, stop: () => clearInterval(timer) };
}
