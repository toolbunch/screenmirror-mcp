// Offline checks, run locally and in CI:   npm run check
// Nothing here needs Screen Mirror or a device. Anything that sends input must still be tried
// on a real mirrored device (see CONTRIBUTING.md).
import { execFileSync } from 'child_process';
import fs from 'fs';

const root = new URL('..', import.meta.url);
const file = (f) => new URL(f, root);
const read = (f) => fs.readFileSync(file(f), 'utf8');
const json = (f) => JSON.parse(read(f));
let failed = 0;
const check = (name, fn) => {
  try { fn(); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); }
};
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };

// Runs the server with the given JSON-RPC messages and returns its replies by id.
// `platform` fakes process.platform, so the macOS guard can be tested on a Mac.
function talk(messages, platform) {
  const input = `${messages.map((m) => JSON.stringify(m)).join('\n')}\n`;
  const args = platform
    ? ['-e', `Object.defineProperty(process,'platform',{value:'${platform}'}); require('./server.js')`]
    : ['server.js'];
  const out = execFileSync('node', args, { cwd: root, input, stdio: ['pipe', 'pipe', 'ignore'] });
  return Object.fromEntries(out.toString().trim().split('\n').map((l) => JSON.parse(l)).map((r) => [r.id, r]));
}

const init = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'check', version: '1' } } };
const list = { jsonrpc: '2.0', id: 2, method: 'tools/list' };
const call = { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_mirrors', arguments: {} } };
const { version } = json('package.json');

check('protocol: initialize and tools/list', () => {
  const r = talk([init, list]);
  assert(r[1].result.serverInfo.version === version, 'serverInfo.version differs from package.json');
  assert(r[2].result.tools.length === json('manifest.json').tools.length, 'tools/list and manifest.json list different numbers of tools');
});

check('off macOS: every tool call fails with the macOS-only message', () => {
  const r = talk([init, list, call], process.platform === 'darwin' ? 'win32' : undefined);
  assert(r[2].result.tools.length > 0, 'tools/list is empty');
  assert(r[3].result.isError === true && /runs only on macOS/.test(r[3].result.content[0].text), 'no macOS-only error');
});

check('versions match package.json', () => {
  for (const f of ['manifest.json', '.claude-plugin/plugin.json', 'plugin.json']) {
    assert(json(f).version === version, `${f} says ${json(f).version}`);
  }
  for (const f of ['.claude-plugin/marketplace.json', '.agents/plugins/marketplace.json']) {
    for (const p of json(f).plugins) assert(p.version === version, `${f} says ${p.version}`);
  }
  const server = json('server.json');
  assert(server.version === version, `server.json says ${server.version}`);
  for (const p of server.packages) assert(p.version === version, `server.json package ${p.identifier} says ${p.version}`);
  assert(read('README.md').includes(`**Version ${version}**`), 'README.md version line');
  assert(read('CHANGELOG.md').includes(`## ${version}`), 'CHANGELOG.md has no entry for this version');
});

check('MCP Registry entry matches package.json', () => {
  const pkg = json('package.json');
  const server = json('server.json');
  assert(pkg.mcpName === server.name, `package.json mcpName ${pkg.mcpName} differs from server.json name ${server.name}`);
  assert(server.description.length <= 100, `server.json description is ${server.description.length} characters; the registry allows 100`);
  const npm = server.packages.find((p) => p.registryType === 'npm');
  assert(npm && npm.identifier === pkg.name, 'server.json has no npm package named like package.json');
});

check('docs/REFERENCE.md is up to date', () => {
  const fresh = execFileSync('node', ['scripts/make-reference.mjs'], { cwd: root }).toString();
  assert(fresh === read('docs/REFERENCE.md'), 'run npm run reference');
});

check('npm package holds only the server', () => {
  const [pack] = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json'], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }));
  const files = pack.files.map((f) => f.path).sort();
  assert(JSON.stringify(files) === JSON.stringify(['LICENSE', 'README.md', 'package.json', 'server.js']), files.join(', '));
});

check('App Store links carry a campaign', () => {
  const ok = /^https:\/\/apps\.apple\.com\/app\/apple-store\/id1612180624\?pt=120794097&ct=(github|mcpb|claude-plugin|codex-plugin|npm|CHANNEL)&mt=8$/;
  const tracked = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root }).toString().trim().split('\n');
  for (const f of tracked.filter((t) => /\.(md|json|yml|js|mjs)$/.test(t))) {
    for (const [url] of read(f).matchAll(/https:\/\/apps\.apple\.com[^\s)"'\]>`]*/g)) {
      assert(ok.test(url), `${f}: ${url}`);
    }
  }
});

check('no symlinks or .DS_Store tracked', () => {
  const staged = execFileSync('git', ['ls-files', '-s'], { cwd: root }).toString().trim().split('\n');
  for (const line of staged) {
    const [mode, , , path] = line.split(/\s+/);
    assert(mode !== '120000', `symlink: ${path}`);
    assert(!path.endsWith('.DS_Store'), `tracked: ${path}`);
  }
});

if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log('\nall checks passed');
