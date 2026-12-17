# Contributing

## Layout

- `server.js`: the whole server. Node 20+, no dependencies, MCP over stdio, shelling out to
  `/usr/bin/osascript`. It contains:
  - the AppleScript snippets, with values passed through `argv` and never spliced into the source
  - the error-number mapping
  - mirror resolution
  - the US-ANSI key tables
  - the tools
  - the stdio loop

  Each mirror has its own promise queue. Calls to one mirror run one at a time, in arrival order;
  calls to different mirrors run in parallel. `release` jumps its mirror's queue so it can cancel a
  running `play`. On exit, the server releases every mirror it played to.
- `manifest.json`: the desktop extension (`.mcpb`, `server.type: node`).
- `package.json`: the npm package (`npx screenmirror-mcp`), and the single source of the version.
- `.claude-plugin/`, `.mcp.json`, `skills/drive-mirrored-phone/SKILL.md`: the Claude Code plugin.
  The repo is its own plugin marketplace.
- `plugin.json`, `mcp.json`, `.agents/plugins/marketplace.json`: the same plugin in the portable
  [Agent Plugins](https://agent-plugins.org/) format, which Codex reads. It reuses `skills/`.
  `mcp.json` names the server as `${PLUGIN_ROOT}/server.js`; `.mcp.json` uses
  `${CLAUDE_PLUGIN_ROOT}`, which only Claude Code expands, so keep the two in step. Codex-only
  settings (display name, icon, links) go under `extensions."com.openai"` in `plugin.json`.
- `scripts/`: `sync-version.mjs`, `make-reference.mjs`, `pack.sh`, `check.mjs`.
- `server.json`: the [MCP Registry](https://registry.modelcontextprotocol.io) entry,
  `io.github.toolbunch/screenmirror-mcp`. It must equal `mcpName` in `package.json`, and its
  description is at most 100 characters.
- `glama.json`: names the maintainers of the [Glama](https://glama.ai/mcp/servers) listing.
- `.github/`: issue templates, `check.yml` (runs `npm run check` on every PR) and `release.yml`
  (on a `v*` tag: publishes to npm, creates the GitHub Release with the `.mcpb`, then publishes
  `server.json` to the MCP Registry).
- `CHANGELOG.md`: one section per version, `## <version>`. The release notes are taken from it.
- `docs/REFERENCE.md`: the exact text each client is given. It is generated.

## Commands

```bash
npm run sync-version   # copy package.json's version into manifest.json, server.json and the plugin manifests
npm run check          # offline checks; CI runs the same
npm run reference      # regenerate docs/REFERENCE.md from the server's own replies
npm run pack:mcpb      # dist/screenmirror-mcp-<version>.mcpb
npm pack --dry-run     # what npm would publish
```

There is no automated test suite. Anything that sends input must be tried against a real
mirrored device with Screen Mirror running. Offline, you can test only the protocol (see the
smoke test in the README) and the argument errors: a bad key, a bad combo, an empty script.

## Issues and pull requests

Report bugs and ideas in GitHub Issues. For a larger change, open an issue first so we can
agree on it before you write the code. Anything private, including security problems, goes to
tools@toolbunch.com.

## Conventions

- **The server runs only on macOS.** Off macOS it still answers `initialize` and `tools/list`,
  but every tool call returns the macOS-only error without running anything.
- **Every App Store link carries a campaign**, so sales can be traced to where the link was:
  `https://apps.apple.com/app/apple-store/id1612180624?pt=120794097&ct=CHANNEL&mt=8`, where
  `CHANNEL` is `github` (README, docs, GitHub files), `mcpb` (`manifest.json`),
  `claude-plugin` (Claude Code plugin and skill), `codex-plugin` (root `plugin.json`) or `npm`.
  `npm run check` rejects any other App Store URL.
- **Change the version only in `package.json`**, run `npm run sync-version`, and add a
  `CHANGELOG.md` section for it.
- **Server instructions and tool descriptions are runtime payload**, sent to the model with every
  request. Keep them to what an agent needs at the moment it calls the tool. Longer guidance goes in
  the skill or the README.
- **`docs/REFERENCE.md` is generated.** Never hand-edit it; run `npm run reference`.
- **Adding or removing a tool means changing four places:** `server.js`, the `tools` array in
  `manifest.json`, the README tool table, and `docs/REFERENCE.md` (regenerated). Adding, dropping or
  changing a tool is a minor version bump.
- **`INTERFACES` in `server.js` lists the Screen Mirror interface versions this server speaks.**
  Screen Mirror reports its version through its `interface version` command. `listMirrors()` checks
  it, and every tool that reaches a mirror goes through `listMirrors()`.
  - Screen Mirror raises the version on every change, additive ones included. An unknown version
    therefore forces an update of this server.
  - Add a version only after checking every command and step-language change it made.
  - Keep older versions in the list, so the server still works with older Screen Mirrors.
- **Every result says what was SENT, not what happened.** `screenshot` is the only tool that
  observes.
- **stdout carries the protocol.** Log only with `log()`, which writes to stderr.
- Errors an agent can act on are tool results with `isError: true`, not JSON-RPC errors.
- Before changing tool descriptions or the skill, read "Driving a mirrored phone" in the README.
  It records how real devices behave.
