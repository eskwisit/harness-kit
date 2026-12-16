import type { Command } from './command-context.ts';

/** The help text of the built-in hk commands. */
export const coreHelp: Record<string, string> = {
  init: 'hk init [--force]: Write the profile file for this repo. --force writes it again.',
  roles: 'hk roles: Show the roles of this repo and what each role does.',
  rules: 'hk rules: Show the rules for the agent.',
  context: 'hk context [paths] [--role <id>]: Show the rules and the notes for the paths, for one role.',
  sync: 'hk sync [--check]: Write the agent files. --check only tells which files are old.',
  mcp: 'hk mcp [--json]: List the MCP servers of your coding agents and the roles that each server serves.',
  agents: 'hk agents [--all] [--watch] | start --role <id> --goal "<goal>" | end <id>: Show the subagent runs. --all also shows the old runs.',
};

/**
 * Tells if the arguments are a help request.
 * @param args - The arguments after the command name.
 * @returns true when an argument before `--` is --help or -h.
 */
export function wantsHelp(args: string[]): boolean {
  const end = args.indexOf('--');
  return (end < 0 ? args : args.slice(0, end)).some((a) => a === '--help' || a === '-h');
}

/**
 * Makes the help text of one command.
 * @param name - The command name.
 * @param command - The command, with its optional help text.
 * @returns The help text of the command, or a generic line with its name.
 */
export function commandUsage(name: string, command: Command): string {
  return command.help ?? coreHelp[name] ?? `hk ${name} [args]: This command has no help text.`;
}

/**
 * Makes the help text of hk.
 * @param names - The names of all known commands.
 * @returns The help line with the command names.
 */
export function overview(names: string[]): string {
  return `hk <${names.join('|')}>. Use hk <command> --help for the help of one command. A missing command comes from a harness that is not installed or not in the plugins list of the profile.`;
}
