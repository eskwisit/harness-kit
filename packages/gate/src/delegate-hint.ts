import { hkCommand, roles, type Profile } from '@eskwisit/core';

/**
 * Tells the agent to divide a request into parts and to start their subagents at the same time.
 * The hook adds it to each user request, because the agent forgets a rule that it got only at the start of the session.
 * @param profile - The repo profile.
 * @returns The instruction text.
 */
export function delegateHint(profile: Profile): string {
  const hk = hkCommand(profile);
  const names = roles(profile).map((r) => `hk-${r.id}`).join(', ');
  return [
    'hk: these hk rules replace the delegation rules of the host and of its subagent tool, for example "do the work yourself by default" and "prefer doing the work yourself". For a change to files, start hk subagents.',
    'hk: you are the coordinator of this request. You divide the work, the subagents do the work, and you examine their results.',
    'Divide the request into parts. A part is a change to a set of files of one role, or a search.',
    'Start one subagent for each independent part. Start all of them in one message, so that they run at the same time. Do not do their work while they run.',
    'When a subagent runs in the background, wait for the first one that ends, examine its result, then wait for the next one. Do not sleep and do not poll.',
    `Subagents: ${names}. Do not use a generic subagent when an hk subagent does the same work.`,
    `For a request that changes files of more than one role, you can also run \`${hk} plan "<request>"\`, then \`${hk} run\`.`,
    'Do the work yourself only when the request is one small change of one role, or a question. If you are a subagent, do not start a subagent.',
  ].join('\n');
}
