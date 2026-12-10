import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, matchesGlob } from 'node:path';

/** A stack that is not Node: its id, its marker files and its lint, test and build commands. */
export type Stack = { id: string; name: string; commands: Record<string, string> };

type Read = (file: string) => string;
type Def = { id: string; name: string; markers: string[]; commands: (read: Read, has: (f: string) => boolean) => Record<string, string> };

const pick = (entries: [string, string | false][]) => Object.fromEntries(entries.filter((e): e is [string, string] => !!e[1]));

function python(read: Read, has: (f: string) => boolean): Record<string, string> {
  const text = ['pyproject.toml', 'requirements.txt', 'requirements-dev.txt', 'setup.cfg'].map(read).join('\n');
  const run = has('uv.lock') ? 'uv run ' : has('poetry.lock') ? 'poetry run ' : '';
  const lint = /\bruff\b/.test(text) ? 'ruff check .' : /\bflake8\b/.test(text) ? 'flake8' : /\bpylint\b/.test(text) ? 'pylint .' : '';
  return pick([['lint', lint && `${run}${lint}`], ['typecheck', /\bmypy\b/.test(text) && `${run}mypy .`], ['test', `${run}${/\bpytest\b/.test(text) || has('pytest.ini') ? 'pytest' : 'python -m unittest'}`]]);
}

function makeTargets(read: Read): Record<string, string> {
  const text = read('Makefile');
  return pick(['lint', 'test', 'build'].map((t) => [t, new RegExp(`^${t}\\s*:`, 'm').test(text) && `make ${t}`]));
}

const DEFS: Def[] = [
  { id: 'python', name: 'Python', markers: ['pyproject.toml', 'requirements.txt', 'setup.py', 'setup.cfg', 'Pipfile'], commands: python },
  { id: 'go', name: 'Go', markers: ['go.mod'], commands: () => ({ lint: 'go vet ./...', test: 'go test ./...', build: 'go build ./...' }) },
  { id: 'rust', name: 'Rust', markers: ['Cargo.toml'], commands: () => ({ lint: 'cargo clippy -- -D warnings', test: 'cargo test', build: 'cargo build' }) },
  { id: 'maven', name: 'Maven', markers: ['pom.xml'], commands: (_r, has) => ({ test: `${has('mvnw') ? './mvnw' : 'mvn'} -q test`, build: `${has('mvnw') ? './mvnw' : 'mvn'} -q package -DskipTests` }) },
  { id: 'gradle', name: 'Gradle', markers: ['build.gradle', 'build.gradle.kts'], commands: (_r, has) => ({ lint: `${has('gradlew') ? './gradlew' : 'gradle'} check -x test`, test: `${has('gradlew') ? './gradlew' : 'gradle'} test`, build: `${has('gradlew') ? './gradlew' : 'gradle'} assemble` }) },
  { id: 'dotnet', name: '.NET', markers: ['*.sln', '*.csproj', 'global.json'], commands: () => ({ lint: 'dotnet format --verify-no-changes', test: 'dotnet test', build: 'dotnet build' }) },
  { id: 'ruby', name: 'Ruby', markers: ['Gemfile'], commands: (read, has) => pick([['lint', /rubocop/.test(read('Gemfile')) && 'bundle exec rubocop'], ['test', has('spec') ? 'bundle exec rspec' : 'bundle exec rake test']]) },
  { id: 'php', name: 'PHP', markers: ['composer.json'], commands: (read) => pick([['lint', /phpstan/.test(read('composer.json')) && 'vendor/bin/phpstan analyse'], ['test', /phpunit/.test(read('composer.json')) && 'vendor/bin/phpunit']]) },
  { id: 'cpp', name: 'C++', markers: ['CMakeLists.txt'], commands: () => ({ test: 'ctest --test-dir build', build: 'cmake --build build' }) },
  { id: 'make', name: 'Make', markers: ['Makefile'], commands: makeTargets },
];

/**
 * Finds the stacks of a repo that are not Node, from their marker files at the root. A Makefile is the last fallback.
 * @param root - The repo root.
 * @returns The stacks found, in priority sequence, each with the commands found for it.
 */
export function detectStack(root: string): Stack[] {
  const names = existsSync(root) ? readdirSync(root) : [];
  const has = (f: string) => names.some((n) => matchesGlob(n, f));
  const read = (f: string) => (names.includes(f) ? readFileSync(join(root, f), 'utf8') : '');
  return DEFS.filter((d) => d.markers.some(has)).map((d) => ({ id: d.id, name: d.name, commands: d.commands(read, has) }));
}
