# Changelog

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
  and the `drive-mirrored-phone` skill. It has its own `.codex-plugin/mcp.json`, because Codex
  doesn't expand `${CLAUDE_PLUGIN_ROOT}`.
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
