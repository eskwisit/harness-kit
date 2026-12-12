import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { detectStack } from '../src/detect-stack.ts';
import { detectTools } from '../src/detect-tools.ts';
import { load } from '../src/profile.ts';
import { repo } from '../src/testing/repo.ts';

const pkg = (p: object) => `${JSON.stringify({ name: 'demo', ...p })}\n`;

test('detectTools finds the Angular ecosystem and the UI libraries from all the package.json files', () => {
  const r = repo({
    'package.json': pkg({ dependencies: { '@angular/core': '^20', '@ngrx/signals': '^20', '@angular/material': '^20' }, devDependencies: { nx: '^21', vitest: '^3' } }),
    'libs/ui/package.json': pkg({ peerDependencies: { '@spartan-ng/brain': '^1' } }),
  });
  const found = detectTools(r.root);
  assert.deepEqual(found.tools, ['Nx', 'Angular', 'NgRx Signals', 'Vitest']);
  assert.deepEqual(found.uiLibraries, ['@angular/material', '@spartan-ng/brain']);
});

test('detectTools finds Bootstrap and Foundation as UI libraries', () => {
  const r = repo({ 'package.json': pkg({ dependencies: { bootstrap: '^5', 'foundation-sites': '^6' } }) });
  assert.deepEqual(detectTools(r.root).uiLibraries, ['bootstrap', 'foundation-sites']);
});

test('detectTools finds the build, UI, chart, date and commit tools', () => {
  const deps = { '@angular/build': '^20', 'ng-packagr': '^20', '@angular/cdk': '^20', 'ngx-echarts': '^20', echarts: '^6', 'date-fns': '^4', tailwindcss: '^4', postcss: '^8', '@commitlint/cli': '^20', stylelint: '^16' };
  const r = repo({ 'package.json': pkg({ devDependencies: deps }) });
  assert.deepEqual(detectTools(r.root).tools, ['Angular build', 'ng-packagr', 'Angular CDK', 'ECharts', 'date-fns', 'Tailwind CSS', 'PostCSS', 'commitlint', 'Stylelint']);
});

test('load without harness.json gives the tools and the commands of the known tools of a Node repo', () => {
  const r = repo({ 'package.json': pkg({ devDependencies: { eslint: '^9', vitest: '^3' } }), 'eslint.config.js': 'export default [];\n' });
  const p = load(r.root);
  assert.equal(p.workspace, 'node');
  assert.deepEqual(p.tools, ['Vitest', 'ESLint']);
  assert.deepEqual(p.commands, { lint: 'npx eslint .', test: 'npx vitest run' });
});

test('load uses the package.json scripts before the commands of the tools', () => {
  const r = repo({ 'package.json': pkg({ scripts: { test: 'vitest' }, devDependencies: { vitest: '^3' } }) });
  assert.equal(load(r.root).commands['test'], 'npm run test');
});

test('load gives a Prettier format command only when the repo has a Prettier config', () => {
  const deps = { devDependencies: { prettier: '^3' } };
  assert.equal(load(repo({ 'package.json': pkg(deps), '.prettierrc': '{}\n' }).root).commands['format'], 'npx prettier --check .');
  assert.equal(load(repo({ 'package.json': pkg({ ...deps, prettier: {} }) }).root).commands['format'], 'npx prettier --check .');
  assert.equal(load(repo({ 'package.json': pkg(deps) }).root).commands['format'], undefined);
});

test('an Nx repo with a Prettier config gets nx format:check', () => {
  const r = repo({ 'package.json': pkg({ devDependencies: { prettier: '^3', nx: '^21' } }), 'nx.json': '{}\n', 'prettier.config.js': 'export default {};\n' });
  assert.equal(load(r.root).commands['format'], 'npx nx format:check --base={base}');
});

test('load gives a Stylelint style command only when the repo has a Stylelint config', () => {
  const deps = { devDependencies: { stylelint: '^16' } };
  assert.equal(load(repo({ 'package.json': pkg(deps), '.stylelintrc.json': '{}\n' }).root).commands['style'], 'npx stylelint "**/*.{css,scss}"');
  assert.equal(load(repo({ 'package.json': pkg(deps) }).root).commands['style'], undefined);
});

test('the style command skips the files of .gitignore, but not when the repo has a .stylelintignore', () => {
  const files = { 'package.json': pkg({ devDependencies: { stylelint: '^16' } }), '.stylelintrc.json': '{}\n', '.gitignore': 'dist\n' };
  assert.equal(load(repo(files).root).commands['style'], 'npx stylelint "**/*.{css,scss}" --ignore-path .gitignore');
  assert.equal(load(repo({ ...files, '.stylelintignore': 'dist\n' }).root).commands['style'], 'npx stylelint "**/*.{css,scss}"');
});

test('a Python repo without package.json gets the python stack and its commands', () => {
  const r = repo({ 'pyproject.toml': '[tool.ruff]\n[dependency-groups]\ndev = ["pytest", "mypy"]\n', 'uv.lock': '' });
  rmSync(join(r.root, 'package.json'));
  const p = load(r.root);
  assert.equal(p.workspace, 'python');
  assert.deepEqual(p.tools, ['Python']);
  assert.deepEqual(p.commands, { lint: 'uv run ruff check .', typecheck: 'uv run mypy .', test: 'uv run pytest' });
});

test('detectStack finds Go, .NET and the Makefile fallback', () => {
  const r = repo({ 'go.mod': 'module x\n', 'App.sln': '', Makefile: 'lint:\n\techo\ntest: lint\n\techo\n' });
  const stacks = detectStack(r.root);
  assert.deepEqual(stacks.map((s) => s.id), ['go', 'dotnet', 'make']);
  assert.deepEqual(stacks[2]?.commands, { lint: 'make lint', test: 'make test' });
});
