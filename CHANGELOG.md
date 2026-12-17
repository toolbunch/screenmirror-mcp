# Changelog

## 3.0.4

No change to what the server does.

- **Releases publish to npm by themselves again.** 3.0.3 had to be published to npm by hand:
  the release workflow's trusted publishing sign-in failed, and npm fell back to a placeholder
  token and reported a misleading 404. The workflow no longer sets that placeholder, uses npm 11,
  and logs the publish in detail.

## 3.0.3

No change to what the server does.

- **Listed in the official MCP Registry** as `io.github.toolbunch/screenmirror-mcp`.
  `package.json` carries the matching `mcpName`, `server.json` holds the entry, and each release
  publishes it.
- New short description everywhere: "Let AI agents drive multiple iPhones and iPads, camera
  included, with Screen Mirror on your Mac."
- More keywords, so the package is easier to find on npm.
- `glama.json` names the maintainers of the Glama listing.

## 3.0.2

- **macOS only, with a clear error elsewhere.** On Windows or Linux the server still starts,
  but every tool returns an error saying it runs only on macOS, instead of failing with
  `spawn /usr/bin/osascript ENOENT`.
- **Fixed: a connected device with no Screen Mirror window broke every tool.** Screen Mirror
  reports such a device with window id -1 (for example after its free trial ends). The server
  treated it as mirrored and passed `-1` to osascript, which failed with `illegal option -- 1`.
  It is now listed as not mirrored, with `connected_without_window: true`, and the tools say
  the user must open it in Screen Mirror, or buy Screen Mirror if its trial has ended.
- **Codex plugin.** `codex plugin marketplace add toolbunch/screenmirror-mcp` installs the server
  and the `drive-mirrored-phone` skill. It uses the portable Agent Plugins format (`plugin.json`
  and `mcp.json` at the repo root).
- **Node.js 20 or later** is now required. Node 18 is past its end of life. Claude Desktop brings
  its own Node.
- Support: GitHub Issues for bugs and ideas, tools@toolbunch.com for anything private, and a
  privacy policy at https://toolbunch.com/screenmirror-mcp/privacy-policy/.
- The README now says what the agent can do on the device, what the server runs and sends,
  and how each install updates.

## 3.0.1

First public release. A single dependency-free Node.js server that drives Screen Mirror 2.52
or later through its AppleScript commands, with six tools: `list_mirrors`, `screenshot`,
`play`, `type_text`, `press_keys` and `release`. Ships as an npm package, a Claude Desktop
extension (`.mcpb`) and a Claude Code plugin.
