#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { commit, plan as commitPlan, validate } from './commit.ts';
import { context } from './context.ts';
import { format, gate } from './gate.ts';
import { git, resolveBase } from './git.ts';
import { detect, load, PROFILE_FILE, serialize } from './profile.ts';
import { checkProse, dictionaryPath, extract, SOFTWARE_TERMS } from '@eskwisit/ste';
import { steLexicon } from './checks/ste.ts';
import { ticketCommand } from './ticket-command.ts';
import { sync } from './sync.ts';
import { ROLES } from './superagent/roles.ts';

const out = (line: string) => process.stdout.write(`${line}\n`);
const root = () => git(process.cwd(), ['rev-parse', '--show-toplevel']);

const commands: Record<string, (args: string[]) => Promise<number> | number> = {
  init: (args) => {
    const file = join(root(), PROFILE_FILE);
    if (existsSync(file) && !args.includes('--force')) return fail(`${PROFILE_FILE} exists. Use --force to write it again.`);
    writeFileSync(file, serialize(detect(root())));
    out(`wrote ${PROFILE_FILE}`);
    return 0;
  },
  roles: () => {
    for (const r of ROLES) out(`${r.id}: ${r.does}${r.write.length ? '' : ' (read only)'}`);
    return 0;
  },
  context: (args) => {
    const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { role: { type: 'string' } } });
    out(context(load(root()), positionals, values.role));
    return 0;
  },
  gate: (args) => gateCommand(args),
  ste: (args) => steCommand(args),
  commit: (args) => commitCommand(args),
  sync: (args) => {
    const stale = sync(load(root()), args.includes('--check'));
    if (args.includes('--check') && stale.length) return fail(`stale: ${stale.join(', ')}. Run: hk sync`);
    out(stale.length ? `wrote ${stale.join(', ')}` : 'up to date');
    return 0;
  },
  ...ticketCommand(fileURLToPath(import.meta.url)),
};

function gateCommand(args: string[]): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { ticket: { type: 'string' }, base: { type: 'string' }, 'no-commands': { type: 'boolean' }, json: { type: 'boolean' } },
  });
  const profile = load(root());
  const ticketId = values.ticket ?? process.env['HK_TICKET'];
  const ticket = ticketId ? readTicket(profile.root, ticketId) : null;
  const role = ticket?.role ?? positionals[0] ?? 'all';
  const base = ticket?.base ?? resolveBase(profile.root, values.base ?? profile.base);
  const proof = gate(profile, { role, base, scope: ticket?.paths, commands: !values['no-commands'] });
  if (values.json) out(JSON.stringify(proof));
  else {
    const failed = proof.steps.find((s) => !s.ok);
    out(`gate ${role}: ${proof.ok ? 'pass' : `fail at ${failed?.name}`} (${proof.steps.map((s) => s.name).join(', ')})`);
    if (failed?.out) out(failed.out);
  }
  return proof.ok ? 0 : 1;
}

function readTicket(rootDir: string, id: string): { role: string; base: string; paths: string[] } {
  const dir = git(rootDir, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  return JSON.parse(readFileSync(join(dir, 'hk', 'tickets', `${id}.json`), 'utf8')) as { role: string; base: string; paths: string[] };
}

async function steCommand(args: string[]): Promise<number> {
  if (args[0] === 'import') {
    if (!args[1]) return fail('give the path of the ASD-STE100 PDF');

    const dict = await extract(resolve(args[1]));
    const target = dictionaryPath();
    const { mkdirSync } = await import('node:fs');
    mkdirSync(join(target, '..'), { recursive: true });
    writeFileSync(target, JSON.stringify(dict));
    out(`wrote ${target}: ${dict.approved.length} approved, ${Object.keys(dict.rejected).length} not approved`);
    return 0;
  }
  const profile = existsSync(PROFILE_FILE) ? load(root()) : null;
  const opts = { lexicon: steLexicon(), terms: new Set([...SOFTWARE_TERMS, ...(profile?.ste.terms ?? [])]) };
  const inputs = args.length ? args.map((f) => [f, readFileSync(f, 'utf8')]) : [['-', readFileSync(0, 'utf8')]];
  let issues = 0;
  for (const [file, text] of inputs) {
    for (const i of checkProse(text!, opts)) {
      issues++;
      out(`${file}:${i.line} ${i.message}`);
    }
  }
  return issues ? 1 : 0;
}

function commitCommand(args: string[]): number {
  const profile = load(root());
  if (args[0] === 'check') {
    const msg = args[1] && existsSync(args[1]) ? readFileSync(args[1], 'utf8') : (args[1] ?? '');
    const errors = validate(msg, profile);
    errors.forEach((e) => out(`commit: ${e}`));
    return errors.length ? 1 : 0;
  }
  if (args[0] === 'plan') {
    for (const g of commitPlan(profile)) out(`${g.scope}: ${g.files.join(' ')}`);
    out('Order: deps and config, testing, util, common, data-access, data-store, ui, shared, domains, apps, docs. Add ! after the scope for a break of a published API.');
    return 0;
  }
  const split = args.indexOf('--');
  const { values } = parseArgs({ args: split < 0 ? args : args.slice(0, split), options: { message: { type: 'string', short: 'm' } } });
  if (!values.message) return fail('give -m "<type>(<scope>): <summary>" -- <paths>');
  out(commit(profile, values.message, split < 0 ? [] : args.slice(split + 1)));
  return 0;
}

function fail(message: string): number {
  process.stderr.write(`${message}\n`);
  return 1;
}

const [name = 'help', ...rest] = process.argv.slice(2);
const handler = commands[name];
if (!handler) {
  out(`hk <${Object.keys(commands).join('|')}>`);
  process.exitCode = name === 'help' ? 0 : 1;
} else {
  try {
    process.exitCode = await handler(rest);
  } catch (e) {
    process.exitCode = fail(e instanceof Error ? e.message : String(e));
  }
}
