import type { Plugin } from '../plugin.ts';
import type { Rule } from '../rules.ts';

const VIEW = ['**/*.html', '**/*.ts', '**/*.scss'];
const ROLES = ['angular-ui', 'a11y', 'charts', 'styles', 'reviewer', 'e2e-tester'];

const rule = (id: string, text: string): Rule => ({ id: `a11y.${id}`, text, globs: VIEW, roles: ROLES });

const rules: Rule[] = [
  rule('native', 'Use native elements first: button for an action, a for navigation. Do not put a click on div or span.'),
  rule('name', 'Give each interactive element an accessible name: visible text, aria-label or aria-labelledby.'),
  rule('keyboard', 'Make each interactive element operate with the keyboard: Tab, Enter, Space and Escape.'),
  rule('focus', 'Keep a visible focus indicator. Do not remove the outline without a replacement.'),
  rule('focus-trap', 'In a dialog, keep the focus inside and return it to the trigger when the dialog closes.'),
  rule('img', 'Give each img an alt text. Use alt="" for an image that is only decoration.'),
  rule('label', 'Connect each form control to a label. Connect each error message with aria-describedby.'),
  rule('live', 'Announce dynamic status changes with aria-live or role="status".'),
  rule('apg', 'Use the WAI-ARIA Authoring Practices pattern for tabs, dialog, menu, combobox and listbox.'),
  rule('aria-min', 'Do not add ARIA when a native element gives the same semantics.'),
  rule('contrast', 'Keep the text contrast at 4.5:1 minimum, and 3:1 for large text and UI parts.'),
  rule('color', 'Do not use color as the only means to show information.'),
  rule('headings', 'Use one h1 in each page. Do not skip heading levels.'),
  rule('chart', 'Give each chart a text alternative: an aria-label summary or a data table.'),
  rule('motion', 'Respect prefers-reduced-motion for each animation.'),
];

/** The accessibility plugin. Add it to the plugins of a repo with a user interface. */
export const a11y: Plugin = {
  id: 'a11y',
  rules,
  upstream: { title: 'WAI-ARIA Authoring Practices', when: 'Upstream best practices for accessible widgets. Use this skill before you write or review ARIA roles, keyboard handling or focus.', docs: ['https://www.w3.org/WAI/ARIA/apg/'] },
  roles: [{ id: 'a11y', does: 'WAI-ARIA, keyboard and contrast repairs', write: VIEW, tier: 'mid', commands: ['lint', 'test'], lines: ['Follow WAI-ARIA Authoring Practices.', 'Change only the behavior or layout that the repair makes necessary.'] }],
};
