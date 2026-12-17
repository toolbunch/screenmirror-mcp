// Stamps package.json's version into every file that repeats it.
//   node scripts/sync-version.mjs
import fs from 'fs';

const root = new URL('..', import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, root), 'utf8'));
const { version } = read('package.json');

for (const file of [
  'manifest.json',
  '.claude-plugin/plugin.json', '.claude-plugin/marketplace.json',
  'plugin.json', '.agents/plugins/marketplace.json',
]) {
  const json = read(file);
  if (json.plugins) json.plugins.forEach((p) => { p.version = version; });
  else json.version = version;
  fs.writeFileSync(new URL(file, root), `${JSON.stringify(json, null, 2)}\n`);
}
// server.json: the MCP Registry entry. Its own version and the npm package's.
const server = read('server.json');
server.version = version;
server.packages.forEach((p) => { p.version = version; });
fs.writeFileSync(new URL('server.json', root), `${JSON.stringify(server, null, 2)}\n`);

const readme = new URL('README.md', root);
fs.writeFileSync(readme, fs.readFileSync(readme, 'utf8')
  .replace(/^\*\*Version [^*]+\*\*$/m, `**Version ${version}**`));

console.log(`version ${version}`);
