import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { context } from '../src/context.ts';
import { discoverMcp } from '../src/mcp/discover-mcp.ts';
import { mcpLines, serversFor } from '../src/mcp/route.ts';
import { readMcpToml } from '../src/mcp/read-mcp-toml.ts';
import { workerMcpConfig } from '../src/mcp/worker-mcp-config.ts';
import { repo } from '../src/testing/repo.ts';

const SECRET = 'sk-secret-value';
const put = (base: string, files: Record<string, string>) => {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(base, path)), { recursive: true });
    writeFileSync(join(base, path), text);
  }
};
const home = () => mkdtempSync(join(tmpdir(), 'hk-home-'));
const servers = (extra: Record<string, unknown>) => JSON.stringify({ mcpServers: extra });
const ng = { command: 'npx', args: ['-y', '@angular/cli', 'mcp'], env: { TOKEN: SECRET } };

test('claude: .mcp.json, ~/.claude.json and the project entry of ~/.claude.json', () => {
  const r = repo();
  const h = home();
  put(r.root, { '.mcp.json': servers({ a: { command: 'x' } }) });
  put(h, { '.claude.json': JSON.stringify({ mcpServers: { b: { url: 'https://b.test/mcp', headers: { Authorization: SECRET } } }, projects: { [r.root]: { mcpServers: { c: ng } } } }) });
  const found = discoverMcp(r.root, h);
  assert.deepEqual(found.map((s) => [s.name, s.agent, s.scope, s.transport]), [['a', 'claude', 'project', 'stdio'], ['b', 'claude', 'user', 'http'], ['c', 'claude', 'user', 'stdio']]);
  assert.deepEqual(found[2]?.envKeys, ['TOKEN']);
  assert.equal(found[1]?.url, 'https://b.test/mcp');
  assert.doesNotMatch(JSON.stringify(found), new RegExp(SECRET));
});

test('codex: toml tables with args, url and env, without values', () => {
  const r = repo();
  const h = home();
  put(h, { '.codex/config.toml': `model = "x"\n[mcp_servers.docs]\ncommand = "npx"\nargs = [\n  "-y",\n  "@upstash/context7-mcp",\n]\n[mcp_servers.docs.env]\nAPI = "${SECRET}"\n[mcp_servers.web]\nurl = "https://w.test"\nenv = { K1 = "${SECRET}" }\n[other]\ncommand = "no"\n` });
  put(r.root, { '.codex/config.toml': '[mcp_servers."p q"]\ncommand = "pq"\n' });
  const found = discoverMcp(r.root, h);
  assert.deepEqual(found.map((s) => [s.name, s.scope, s.transport]), [['p q', 'project', 'stdio'], ['docs', 'user', 'stdio'], ['web', 'user', 'http']]);
  assert.deepEqual(found[1]?.args, ['-y', '@upstash/context7-mcp']);
  assert.deepEqual(found[1]?.envKeys, ['API']);
  assert.deepEqual(found[2]?.envKeys, ['K1']);
  assert.doesNotMatch(JSON.stringify(found), new RegExp(SECRET));
  assert.deepEqual(Object.keys(readMcpToml('[mcp_servers.a]\ncommand = "c"\n')), ['a']);
});

test('cursor, antigravity and pi configs', () => {
  const r = repo();
  const h = home();
  put(r.root, { '.cursor/mcp.json': servers({ cu: { command: 'c' } }), '.pi/mcp.json': servers({ pp: { command: 'p' } }) });
  put(h, { '.cursor/mcp.json': servers({ cu2: { url: 'https://c' } }), '.gemini/antigravity/mcp_config.json': servers({ ag: { serverUrl: 'https://a' } }), '.pi/agent/mcp.json': servers({ pu: { command: 'u' } }) });
  const found = discoverMcp(r.root, h);
  assert.deepEqual(found.map((s) => `${s.name}:${s.agent}:${s.scope}`), ['cu:cursor:project', 'pp:pi:project', 'cu2:cursor:user', 'ag:antigravity:user', 'pu:pi:user']);
});

test('missing or bad files give no server, a project server wins over a user server of the same name', () => {
  const r = repo();
  const h = home();
  put(h, { '.cursor/mcp.json': '{bad', '.claude.json': servers({ same: { command: 'user' } }) });
  put(r.root, { '.mcp.json': servers({ same: { command: 'project' } }) });
  const found = discoverMcp(r.root, h);
  assert.deepEqual(found.map((s) => [s.name, s.command, s.scope]), [['same', 'project', 'project']]);
  assert.deepEqual(discoverMcp(r.root, join(h, 'none')).map((s) => s.name), ['same']);
});

test('routing by name and by command, roles and unknown servers', () => {
  const found = discoverMcp(repo({ '.mcp.json': servers({ ang: ng, c7: { command: 'npx', args: ['@upstash/context7-mcp'] }, pw: { command: 'npx', args: ['@playwright/mcp@latest'] }, mine: { command: 'mine' } }) }).root, null);
  assert.deepEqual(serversFor(found, 'e2e-tester').map((s) => s.name), ['c7', 'pw']);
  assert.deepEqual(serversFor(found, 'migrator').map((s) => s.name), ['ang', 'c7']);
  assert.deepEqual(serversFor(found, 'reviewer').map((s) => s.name), ['c7']);
  assert.match(mcpLines(found, 'migrator').join('\n'), /get_best_practices of the angular-cli MCP server/);
  assert.deepEqual(mcpLines(found, 'reviewer'), ['Get library docs with context7 before you use an API you do not know.', 'available MCP servers: mine']);
  assert.deepEqual(mcpLines([], 'reviewer'), []);
});

test('hk context shows the lines of the servers that exist; mcp false hides them', () => {
  const r = repo({ '.mcp.json': servers({ c7: { command: 'npx', args: ['@upstash/context7-mcp'] } }) });
  assert.match(context(r.profile(), [], 'implementer'), /Get library docs with context7/);
  assert.doesNotMatch(context(r.profile({ mcp: false }), [], 'implementer'), /context7/);
});

test('hk mcp lists servers and roles, and --json', () => {
  const r = repo({ '.mcp.json': servers({ c7: { command: 'npx', args: ['@upstash/context7-mcp'], env: { K: SECRET } } }) });
  const run = (...a: string[]) => execFileSync(process.execPath, ['--conditions=hk-source', fileURLToPath(new URL('../src/cli.ts', import.meta.url)), 'mcp', ...a], { cwd: r.root, encoding: 'utf8', env: { ...process.env, HOME: home() } });
  assert.match(run(), /c7: claude, project, stdio, roles all/);
  const json = JSON.parse(run('--json')) as { name: string; roles: string; envKeys: string[] }[];
  assert.deepEqual([json[0]?.name, json[0]?.roles, json[0]?.envKeys], ['c7', 'all', ['K']]);
  assert.doesNotMatch(run('--json'), new RegExp(SECRET));
});

test('worker config references env names and keeps no value', () => {
  const found = discoverMcp(repo({ '.mcp.json': servers({ ang: ng, web: { url: 'https://w' } }) }).root, null);
  const config = workerMcpConfig(found);
  assert.deepEqual(config.mcpServers['ang'], { command: 'npx', args: ['-y', '@angular/cli', 'mcp'], env: { TOKEN: '${TOKEN}' } });
  assert.deepEqual(config.mcpServers['web'], { type: 'http', url: 'https://w' });
  assert.doesNotMatch(JSON.stringify(config), new RegExp(SECRET));
});
