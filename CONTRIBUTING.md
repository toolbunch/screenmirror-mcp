# Contributing

## Layout

- `server.js`: the whole server. Node 18+, no dependencies, MCP over stdio, shelling out to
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
- `scripts/`: `sync-version.mjs`, `make-reference.mjs`, `pack.sh`.
- `docs/REFERENCE.md`: the exact text each client is given. It is generated.

## Commands

```bash
npm run sync-version   # copy package.json's version into manifest.json and .claude-plugin/*
npm run reference      # regenerate docs/REFERENCE.md from the server's own replies
npm run pack:mcpb      # dist/screenmirror-mcp-<version>.mcpb
npm pack --dry-run     # what npm would publish
```

There is no automated test suite. Anything that sends input must be tried against a real
mirrored device with Screen Mirror running. Offline, you can test only the protocol (see the
smoke test in the README) and the argument errors: a bad key, a bad combo, an empty script.

## Conventions

- **Server instructions and tool descriptions are runtime payload**, sent to the model with every
  request. Keep them to what an agent needs at the moment it calls the tool. Longer guidance goes in
  the skill or the README.
- **`docs/REFERENCE.md` is generated.** Never hand-edit it; run `npm run reference`.
- **Adding or removing a tool means changing four places:** `server.js`, the `tools` array in
  `manifest.json`, the README tool table, and `docs/REFERENCE.md` (regenerated). Adding, dropping or
  changing a tool is a minor version bump.
- **Change the version only in `package.json`**, then run `npm run sync-version`.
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
