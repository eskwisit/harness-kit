const quote = (text: string): string => `'${text.replaceAll("'", `'\\''`)}'`;

/**
 * Fills the `{base}` and `{scope}` placeholders of a profile command.
 * @param command - The profile command.
 * @param role - The gate role; `all` scopes by base and other roles by changed files.
 * @param base - The git ref that the command compares with.
 * @param changed - The changed files of the role.
 * @returns The command and the files that a comma made unusable in the scope.
 */
export function fillScope(command: string, role: string, base: string, changed: string[]): { run: string; dropped: string[] } {
  const usable = changed.filter((f) => !f.includes(','));
  const scope = role === 'all' ? `--base=${quote(base)}` : `--files=${quote(usable.join(','))}`;
  return { run: command.replaceAll('{base}', base).replaceAll('{scope}', scope), dropped: changed.filter((f) => f.includes(',')) };
}
