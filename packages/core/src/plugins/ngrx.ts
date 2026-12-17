import { dependsOn } from '../depends-on.ts';
import type { Plugin } from '../plugin.ts';
import type { Upstream } from '../upstream.ts';
import type { Rule } from '../rules.ts';

const SIGNALS = '@ngrx/signals';
const STORE = '@ngrx/store';

const rule = (id: string, text: string, pkg?: string, since?: string): Rule => ({
  id: `ngrx.${id}`,
  text,
  globs: ['**/*.ts'],
  roles: ['state', 'reviewer'],
  ...(pkg ? { pkg } : {}),
  ...(since ? { since } : {}),
});

const rules: Rule[] = [
  rule('signal-store', 'Build a store with signalStore, withState, withComputed and withMethods.', SIGNALS),
  rule('patch-state', 'Change state only with patchState.', SIGNALS),
  rule('rx-method', 'Use rxMethod for an async flow with RxJS.', SIGNALS, '17'),
  rule('entities', 'Use withEntities for a collection.', SIGNALS, '17'),
  rule('feature', 'Use createFeature and createActionGroup. Do not write action types by hand.', STORE),
  rule('selectors', 'Read state with selectors. Do not subscribe to the whole store.', STORE),
  rule('functional-effects', 'Write effects as functional effects: createEffect with { functional: true }.', STORE, '15.2'),
  rule('pure', 'Keep reducers pure. Put side effects in effects or rxMethod.'),
];

const upstream: Upstream = { title: 'NgRx', when: 'Upstream best practices for NgRx. Use this skill before you write or review NgRx signal stores or stores.', docs: ['https://ngrx.io/guide/signals', 'https://ngrx.io/guide/store'] };

/** The NgRx plugin. It plugs in when the repo depends on @ngrx/signals or @ngrx/store. */
export const ngrx: Plugin = { id: 'ngrx', detect: (root) => dependsOn(root, SIGNALS) || dependsOn(root, STORE), rules, upstream };
