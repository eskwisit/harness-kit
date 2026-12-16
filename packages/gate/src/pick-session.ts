function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

function parentSession(): string | null {
  const id = process.env['HK_PARENT_SESSION'];
  const pid = Number(process.env['HK_PARENT_PID']);
  if (!id || !Number.isInteger(pid) || pid <= 0 || pid === process.pid) return null;
  return pid === process.ppid && alive(pid) ? id : null;
}

/**
 * Picks the hk session of this pi process. A process that its parent pi started directly shares the session of the parent.
 * Any other process gets its own session and exports it to its children in HK_SESSION, HK_PARENT_SESSION and HK_PARENT_PID.
 * @returns The session id and whether it is the session of the parent.
 */
export function pickSession(): { id: string; shared: boolean } {
  const parent = parentSession();
  const id = parent ?? `pi-${process.pid}-${Date.now()}`;
  if (!parent) {
    process.env['HK_PARENT_SESSION'] = id;
    process.env['HK_PARENT_PID'] = String(process.pid);
    process.env['HK_SESSION'] = id;
  }
  return { id, shared: parent !== null };
}
