const SESSION_VARS = ['HK_SESSION', 'HK_SESSION_PID', 'HK_PARENT_SESSION', 'HK_PARENT_PID'];

/**
 * Copies an environment without the variables that name an agent session, so that a process of `hk run` never counts as a child of that session.
 * @param env - The environment to copy.
 * @returns The copy without HK_SESSION, HK_SESSION_PID, HK_PARENT_SESSION and HK_PARENT_PID. HK_TICKET stays.
 */
export function withoutSession(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const copy = { ...env };
  for (const name of SESSION_VARS) delete copy[name];
  return copy;
}
