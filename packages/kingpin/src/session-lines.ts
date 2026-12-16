const SHOWN = 6;

/**
 * Lists paths for a line to the agent, and cuts a long list.
 * @param paths The paths.
 * @returns The first paths and the count of the others.
 */
export const shown = (paths: string[]): string => `${paths.slice(0, SHOWN).join(', ')}${paths.length > SHOWN ? `, and ${paths.length - SHOWN} more` : ''}`;

/**
 * Gives the lines for the agent after a landing.
 * @param pulled The paths that other changes of the main checkout changed.
 * @returns One line, or none when nothing was pulled.
 */
export const pulledLines = (pulled: string[]): string[] => (pulled.length ? [`Other changes of the main checkout are now in your checkout: ${shown(pulled)}.`] : []);

/**
 * Gives the line for the agent that tells a merger ticket took the change.
 * @param ticket The id of the merger ticket.
 * @returns The line.
 */
export const conflictLine = (ticket: string): string =>
  `Your last change conflicted with other changes in the main checkout. hk queued merger ticket ${ticket} and runs it in the background. Your checkout now matches the main checkout without that change. Do not do the change again. Do not merge it yourself.`;
