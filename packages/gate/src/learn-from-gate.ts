import type { Plugin, Proof } from '@eskwisit/core';
import { addPending, readPending, writePending } from './pending.ts';
import { commonFolder, failingPaths, signature } from './signature.ts';

/** What the gate knows about its run when it learns from the result. A worker of `hk run` gets no pending list. */
export type LearnContext = { root: string; role: string; session: string; worker: boolean; hk: string; changed: string[]; plugins: Plugin[] };

function onFail(proof: Proof, ctx: LearnContext): string[] {
  const failed = proof.steps.find((s) => !s.ok);
  if (!failed?.out) return [];
  const { check, text, sig } = signature(failed.name, failed.out);
  const paths = failingPaths(ctx.root, failed.out, ctx.changed);
  const known = ctx.plugins.flatMap((p) => p.recall?.(ctx.root, { paths, sig }) ?? []);
  if (ctx.worker) return known.map((l) => `known trap: ${l}`);
  const rest = readPending(ctx.session).filter((f) => f.sig !== sig);
  if (known.length) writePending(ctx.session, rest);
  else addPending(ctx.session, { role: ctx.role, check, sig, text, paths });
  return known.map((l) => `known trap: ${l}`);
}

function onPass(proof: Proof, ctx: LearnContext): string[] {
  const ran = new Set(proof.steps.map((s) => s.name));
  const all = readPending(ctx.session);
  const done = all.filter((f) => f.role === ctx.role && ran.has(f.check));
  if (!done.length) return [];
  writePending(ctx.session, all.filter((f) => !done.includes(f)));
  return done.map((f) => `gate failed earlier: ${f.check}: ${f.text}. Record the fix: ${ctx.hk} notes add "<cause> -> <fix>" --path ${commonFolder(f.paths)} --sig ${f.sig}`);
}

/**
 * Learns from a gate result. A failure prints the stored gotchas that plugins recall for its signature and, when none match, stays pending in the session. A pass prints a prompt to record the fix for each pending failure of the same role and check, then clears them.
 * @param proof - The result of the gate.
 * @param ctx - The repo, role, session and plugins.
 * @returns The lines to print.
 */
export function learnFromGate(proof: Proof, ctx: LearnContext): string[] {
  return proof.ok ? (ctx.worker ? [] : onPass(proof, ctx)) : onFail(proof, ctx);
}
