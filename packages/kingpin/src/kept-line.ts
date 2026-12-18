const SHOWN = 5;

/**
 * Gives the warning for a folder that hk did not remove because it has work that did not land.
 * @param dir The folder that stays.
 * @param reason What the folder has, such as "changes that did not land".
 * @param paths The files of the work, if known. The line shows the first five.
 * @returns The warning line.
 */
export function keptLine(dir: string, reason: string, paths: string[] = []): string {
  const more = paths.length > SHOWN ? ` and ${paths.length - SHOWN} more` : '';
  const files = paths.length ? ` (${paths.slice(0, SHOWN).join(', ')}${more})` : '';
  return `hk kept ${dir}: it has ${reason}${files}. hk does not remove work that did not land. Copy what you need, then remove the folder.`;
}
