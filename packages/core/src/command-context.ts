import { git } from './git.ts';

/** Runs one hk subcommand and gives its exit code. The optional help string is the usage text that `hk <cmd> --help` prints. */
export type Command = ((args: string[], ctx: CommandContext) => Promise<number> | number) & { help?: string };

/** The values that each hk subcommand gets from the CLI. */
export type CommandContext = { cli: string; root: () => string; out: (line: string) => void; fail: (message: string) => number };

/**
 * Makes the context that the hk CLI gives to each subcommand.
 * @param cli - The absolute path of the hk CLI file.
 * @returns The context with the repo root, the output and the failure helpers.
 */
export function commandContext(cli: string): CommandContext {
  return {
    cli,
    root: () => git(process.cwd(), ['rev-parse', '--show-toplevel']),
    out: (line) => process.stdout.write(`${line}\n`),
    fail: (message) => {
      process.stderr.write(`${message}\n`);
      return 1;
    },
  };
}
