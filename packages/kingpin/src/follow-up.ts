import { role as getRole, type Profile } from '@eskwisit/core';
import { add, get, type Ticket } from './store.ts';

const DEFECT = /^DEFECT:.*$/gm;

/**
 * Adds the next ticket of a review after a ticket finishes: a reviewer ticket after a landed ticket of a role in `agents.review`, and one fix ticket after a review that found defects.
 * A fix ticket gets no review.
 * @param profile - The repo profile.
 * @param t - The ticket that finished.
 * @returns The new ticket, or undefined when no review step follows.
 */
export function followUp(profile: Profile, t: Ticket): Ticket | undefined {
  const root = profile.root;
  if (t.status === 'landed' && !t.fixOf && !t.reviewOf && profile.agents.review.includes(t.role)) {
    const goal = [
      `Review ${t.id} (${t.role}): ${t.goal.split('\n')[0]}`,
      `Examine the change of ticket ${t.id} in ${t.paths.join(', ') || 'the repo'}.`,
      'Write one line "DEFECT: <file>:<line> <problem>" for each defect. Write no DEFECT line when the change is correct.',
    ].join('\n');
    return add(root, { role: 'reviewer', goal, paths: t.paths, after: [t.id], reviewOf: t.id }, false, profile);
  }
  if (t.status !== 'done' || !t.reviewOf) return undefined;
  const defects = t.report?.match(DEFECT) ?? [];
  if (!defects.length) return undefined;
  const orig = get(root, t.reviewOf);
  const goal = [`Fix review ${t.id} of ${orig.id}: ${orig.goal.split('\n')[0]}`, ...defects].join('\n');
  return add(root, { role: orig.role, goal, paths: orig.paths, after: [t.id], fixOf: orig.id }, getRole(orig.role, profile).write.length > 0, profile);
}
