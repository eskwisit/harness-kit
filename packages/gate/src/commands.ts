import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { dirtyHashes, git, hkCommand, load, loadPlugins, PROFILE_FILE, readBaseline, resolveBase, snapshot, splitByBaseline, type Command } from '@eskwisit/core';
import { checkProse, defaultLexicon, dictionaryPath, extract, isCodeFile, SOFTWARE_TERMS } from '@eskwisit/ste';
import { agentHook, type RawInput } from './adapters/index.ts';
import { approve, commandKey, grant } from './approvals.ts';
import { failureOutput } from './hook-warning.ts';
import { failureWarning } from './install-hint.ts';
import { gate } from './gate.ts';
import { startJob, waitJob } from './gate-job.ts';
import { withGateLock } from './gate-lock.ts';
import { learnFromGate } from './learn-from-gate.ts';
import { psCommand } from './ps-command.ts';

const gateCommand: Command = async (args, ctx) => {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { ticket: { type: 'string' }, base: { type: 'string' }, 'no-commands': { type: 'boolean' }, json: { type: 'boolean' }, background: { type: 'boolean' }, fast: { type: 'boolean' }, wait: { type: 'string' } },
  });
  if (values.wait) return waitJob(ctx.root(), values.wait, hkCommand(load(ctx.root())), ctx.out);
  const profile = load(ctx.root());
  if (values.background) return background(profile.root, args, ctx.out, hkCommand(profile));
  const ticketId = values.ticket ?? process.env['HK_TICKET'];
  const ticket = ticketId ? readTicket(profile.root, ticketId) : null;
  const role = ticket?.role ?? positionals[0] ?? 'all';
  const base = ticket?.base ?? resolveBase(profile.root, values.base ?? profile.base);
  const plugins = await loadPlugins(profile.root, profile.plugins);
  const checks = Object.assign({}, ...plugins.map((p) => p.checks ?? {}));
  const progress = (line: string) => void process.stderr.write(`${line}\n`);
  const files = ticket ? undefined : gateFiles(profile.root, role, base, positionals.slice(1), ctx.out);
  const run = () => gate(profile, { role, base, files, ref: ticket ? 'HEAD' : undefined, scope: ticket?.paths, commands: !values['no-commands'], fast: values.fast, checks, progress });
  const proof = ticket ? await run() : await withGateLock(profile.root, role, () => snapshot(profile.root, base).tree, run, ctx.out);
  if (values.json) ctx.out(JSON.stringify(proof));
  else {
    const failed = proof.steps.find((s) => !s.ok);
    ctx.out(`gate ${role}: ${proof.ok ? 'pass' : `fail at ${failed?.name}`} (${proof.steps.map((s) => s.name).join(', ')})`);
    if (failed?.out) ctx.out(failed.out);
  }
  const changed = proof.ok ? [] : (files ?? snapshot(profile.root, base).changes.map((c) => c.path));
  const learn = { root: profile.root, role, session: process.env['HK_SESSION'] || 'cli', worker: Boolean(ticketId), hk: hkCommand(profile), changed, plugins };
  const show = values.json ? (line: string) => void process.stderr.write(`${line}\n`) : ctx.out;
  learnFromGate(proof, learn).forEach(show);
  if (ticketId && !proof.ok) writeFileSync(ticketFile(profile.root, `${ticketId}.failed`), `${proof.steps.find((s) => !s.ok)?.out ?? ''}\n`);
  return proof.ok ? 0 : 1;
};

function background(root: string, args: string[], out: (line: string) => void, cli: string): number {
  const id = startJob(root, args.filter((a) => a !== '--background'));
  out(`gate job ${id} started. Wait with: ${cli} gate --wait ${id}`);
  return 0;
}

function gateFiles(root: string, role: string, base: string, given: string[], out: (line: string) => void): string[] | undefined {
  if (given.length) return given.map((f) => relative(root, resolve(f)));
  const baseline = readBaseline(root, role, base);
  if (!baseline) return undefined;
  const { skipped, checked } = splitByBaseline(baseline, dirtyHashes(root, base));
  out(`gate ${role}: skipped ${skipped.length} pre-existing change${skipped.length === 1 ? '' : 's'} from the baseline of hk context`);
  return checked;
}

const ticketFile = (root: string, name: string) => join(git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']), 'hk', 'tickets', name);

function readTicket(root: string, id: string): { role: string; base: string; paths: string[] } {
  return JSON.parse(readFileSync(ticketFile(root, `${id}.json`), 'utf8')) as { role: string; base: string; paths: string[] };
}

const steCommand: Command = async (args, ctx) => {
  if (args[0] === 'import') {
    if (!args[1]) return ctx.fail('give the path of the ASD-STE100 PDF');
    const dict = await extract(resolve(args[1]));
    const target = dictionaryPath();
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, JSON.stringify(dict));
    ctx.out(`wrote ${target}: ${dict.approved.length} approved, ${Object.keys(dict.rejected).length} not approved`);
    return 0;
  }
  const profile = existsSync(PROFILE_FILE) ? load(ctx.root()) : null;
  const opts = { lexicon: defaultLexicon(), terms: new Set([...SOFTWARE_TERMS, ...(profile?.ste.terms ?? [])]) };
  const inputs = args.length ? args.map((f) => [f, readFileSync(f, 'utf8')]) : [['-', readFileSync(0, 'utf8')]];
  let issues = 0;
  for (const [file, text] of inputs) {
    if (isCodeFile(file!)) continue;
    for (const i of checkProse(text!, opts)) {
      issues++;
      ctx.out(`${file}:${i.line} ${i.message}`);
    }
  }
  return issues ? 1 : 0;
};

const hookCommand: Command = async (args, ctx) => {
  const { values } = parseArgs({ args, options: { agent: { type: 'string' } } });
  const agent = values.agent ?? 'claude';
  const text = readFileSync(0, 'utf8').trim();
  try {
    const out = await agentHook(agent, (text ? JSON.parse(text) : {}) as RawInput, ctx.root());
    if (out) ctx.out(JSON.stringify(out));
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    process.stderr.write(`hk hook: ${reason}\n`);
    const warning = failureOutput(agent, text, failureWarning(ctx.root(), reason.split('\n')[0] ?? reason));
    if (warning) ctx.out(JSON.stringify(warning));
  }
  return 0;
};

const approveCommand: Command = async (args, ctx) => {
  const { values, positionals } = parseArgs({ args, options: { command: { type: 'string' } }, allowPositionals: true });
  const root = ctx.root();
  if (values.command) {
    grant(root, [commandKey(values.command)]);
    ctx.out(`accepted one run of: ${values.command}`);
    return 0;
  }
  if (!positionals.length) return ctx.fail('give the protected files that you accept, or --command "<command>"');
  const rels = positionals.map((a) => relative(root, resolve(a)));
  approve(root, rels);
  grant(root, rels);
  ctx.out(`accepted ${rels.join(', ')}`);
  return 0;
};

/** The hk subcommands of the gate harness. */
export const commands: Record<string, Command> = {
  gate: Object.assign(gateCommand, { help: 'hk gate [role] [files...] [--background] [--fast]: Run the checks of the gate for a role. Give files to check only those files. Without files, the gate does not check the changes that existed when hk context --role started. Exit 1 if a check fails. --fast runs only format, style and lint, not test and build; it has no effect for role all. --background starts a job and returns at once. hk gate --wait <id> waits at most 40 s; exit 75 means the job still runs.' }),
  ps: Object.assign(psCommand, { help: 'hk ps [--json] [--kill <pid>]: List the processes that hk started for this repo. --kill stops one of them.' }),
  ste: Object.assign(steCommand, { help: 'hk ste [files]: Check the prose of files against the ASD-STE100 rules. Code files are not checked.' }),
  hook: Object.assign(hookCommand, { help: 'hk hook: Run as an agent hook. Read the hook event from stdin.' }),
  approve: Object.assign(approveCommand, { help: 'hk approve <files> | --command "<command>": Accept a change to protected files, or one run of a command.' }),
};
