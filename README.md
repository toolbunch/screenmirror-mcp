# screenmirror-mcp

**Version 3.0.4**

[![Screen Mirror MCP on Glama](https://glama.ai/mcp/servers/toolbunch/screenmirror-mcp/badge)](https://glama.ai/mcp/servers/toolbunch/screenmirror-mcp)
[![Listed on mcpservers.org](https://mcpservers.org/badge.svg)](https://mcpservers.org/servers/toolbunch/screenmirror-mcp)

An MCP server that lets an AI agent drive an iPhone or iPad mirrored in
[Screen Mirror](https://apps.apple.com/app/apple-store/id1612180624?pt=120794097&ct=github&mt=8) for macOS: press keys, type text, move and click the
pointer, scroll, press the device's Home and volume buttons, and take a screenshot to see
what happened.

It is one dependency-free Node.js file, [`server.js`](server.js), that talks to Screen
Mirror through Screen Mirror's own AppleScript commands. Screen Mirror sends the input to
the device itself, so this server needs no Accessibility or Screen Recording permission and
no window focus — only macOS's permission to control Screen Mirror (Automation), which
macOS asks for the first time a tool is used.

**Requirements**: macOS, **Screen Mirror 2.52 or later** ([Mac App Store](https://apps.apple.com/app/apple-store/id1612180624?pt=120794097&ct=github&mt=8)), a
device mirrored with control connected, and Node.js 20+ (Claude Desktop brings its own). The pointer needs
**AssistiveTouch on the device** (Settings > Accessibility > Touch > AssistiveTouch).

**macOS only.** Screen Mirror is a Mac app, so this server works only on a Mac. On Windows or
Linux it still starts, but every tool returns an error saying it runs only on macOS.

## Get Screen Mirror

This server drives the **Screen Mirror and Control** app, which is on the Mac App Store:

**[Screen Mirror and Control on the Mac App Store](https://apps.apple.com/app/apple-store/id1612180624?pt=120794097&ct=github&mt=8)**

It needs **version 2.52 or later**, the first with the AppleScript commands this server
uses. Earlier versions fail with error -1708; update Screen Mirror from the App Store
(App Store > Updates).

Screen Mirror also reports an **interface version** for its scripting commands and step
language. This release of screenmirror-mcp speaks **interface version 1** only, and checks it
before every action: if Screen Mirror reports another version, nothing is sent and the error
says which side to update.

## Install

### Any MCP client

Most clients (Cursor, Windsurf, VS Code and others) take a JSON entry like this:

```json
{
  "mcpServers": {
    "screenmirror": { "command": "npx", "args": ["-y", "screenmirror-mcp"] }
  }
}
```

(VS Code's `.vscode/mcp.json` uses `"servers"` instead of `"mcpServers"`.)

To run from a checkout instead of npm, use `"command": "node", "args": ["/path/to/screenmirror-mcp/server.js"]`.

### Codex

As a plugin, which adds the server and the `drive-mirrored-phone` skill:

```bash
codex plugin marketplace add toolbunch/screenmirror-mcp
```

Then run `codex`, type `/plugins`, and install **Screen Mirror**. Start a new session to use it.
Codex asks you to approve each Screen Mirror tool call unless you allow them for the session.

Or the server only, in `~/.codex/config.toml`:

```toml
[mcp_servers.screenmirror]
command = "npx"
args = ["-y", "screenmirror-mcp"]
```

### Claude Desktop

Download `screenmirror-mcp-<version>.mcpb` from the
[releases](https://github.com/toolbunch/screenmirror-mcp/releases) and double-click it.

### Claude Code

As a plugin, which adds the server and the `drive-mirrored-phone` skill (the control loop,
step-script recipes and error handling):

```
/plugin marketplace add toolbunch/screenmirror-mcp
/plugin install screenmirror@screenmirror
```

Or the server only:

```bash
claude mcp add screenmirror -- npx -y screenmirror-mcp
```

### Permission

The first call makes macOS ask whether the app running the server (Claude, Codex,
Terminal, …) may control Screen Mirror. If it was declined, turn it on in System Settings >
Privacy & Security > Automation, under that app.

### Passcodes: type them yourself

Don't give your phone's passcode, or any other password, to the AI. Anything you tell it
becomes part of the conversation. That means it is sent to the model, kept in the chat
history and logs, and could be typed somewhere you didn't intend. When the phone asks for
its passcode, enter it yourself: on the phone's own screen, or with your Mac's keyboard in
the Screen Mirror window, with that window in front. Screen Mirror gives you control
while its mouse mode is on and for 2 seconds after each key you type. During that time it
refuses the agent's input (error 1002). The skill tells
agents to stop at a passcode screen and ask you to do this.

A phone that locks while the agent works is a passcode screen waiting for keystrokes.
Typing meant for Spotlight or a note lands in the passcode field instead, and wrong entries
count toward the phone's lockout. Keep Auto-Lock long enough for the session, and expect
the agent to screenshot before it types.

### What an agent can do

The agent drives the device as you would: whatever you could tap or type on the phone, it can
too. That includes buying things, sending messages, changing settings and deleting data. It
acts on what it sees in screenshots, and it can misread them or tap the wrong spot. Watch what
it does, give it narrow tasks, and stop it (call `release`, or quit the client) if it heads
somewhere you didn't intend. Screen Mirror lets you take over at any moment: your own mouse
or keyboard input in its window wins over the agent's.

### What it runs and what it sends

The server makes no network connections and collects nothing. It runs `/usr/bin/osascript`
to send Screen Mirror's AppleScript commands and `/usr/bin/sips` to resize screenshots, which
it writes to a temporary file and deletes straight after reading. Screenshots, the text you
ask it to type and every tool result go to the AI client you use, and from there to that
client's model provider, under that provider's terms. See the
[privacy policy](https://toolbunch.com/screenmirror-mcp/privacy-policy/).

### Updating

- **Claude Desktop**: `.mcpb` extensions don't update themselves. Download the new one from
  the releases and double-click it.
- **Claude Code and Codex plugins**: update the marketplace (`/plugin marketplace update
  screenmirror` in Claude Code, `codex plugin marketplace upgrade` in Codex).
- **`npx -y screenmirror-mcp`**: picks up the newest version on its own.

When Screen Mirror changes its scripting interface, a matching screenmirror-mcp release comes
out first. An `INCOMPATIBLE` error says which of the two to update.

## Tools

| Tool | Does |
|---|---|
| `list_mirrors` | Devices Screen Mirror knows: name, window id (0 when not mirrored now), whether control is connected, and `connected_without_window` for a device that is plugged in but has no Screen Mirror window (for example after the free trial ends) |
| `screenshot` | The device screen as an image (`max_size` caps the longest edge, default 1200; 0 for full resolution) |
| `play` | Sends a step script — any mix of mouse, keys, system buttons and waits |
| `type_text` | Types text (US layout) |
| `press_keys` | Presses keys or combos such as `cmd+space`, with optional `repeat` |
| `release` | Releases everything held and stops a running `play` |

Every tool takes an optional `mirror` (device name or window id); it can be left out when
exactly one device is mirrored. `docs/REFERENCE.md` has the exact text each client is
given. Apart from `screenshot`, every result says what was **sent**, never what happened.

## Step scripts

`play` passes a step script straight to Screen Mirror. One step per line, and each line is
the full state of one HID report, so presses and releases follow from the change between
lines:

```
mouse <buttons> <dx> <dy> [scroll <n>] [hscroll <n>]   buttons: up, left, right, middle, left+right
keys <modifiers and key codes> | keys none            modifiers: command shift option control
                                                      (rcommand … for right-hand); up to 6 Mac key codes
system <names> | system none                          back menu home globe search previous playpause
                                                      next mute volumedown volumeup power
                                                      brightnessdown brightnessup
wait <ms>
release
# comment
```

A tap is `mouse left 0 0` then `mouse up 0 0`; the Home button is `system home` then
`system none`. The whole script is checked before anything is sent, so a bad line (error
1005) sends nothing. `type_text` and `press_keys` just build `keys` scripts; a modified key
goes out as modifier down, key down, key up, modifier up, so the device never sees the key
released together with its modifier.

## Errors

| | Meaning |
|---|---|
| 1001 | Another play is running on this mirror |
| 1002 | The user has control of this mirror |
| 1003 | Control is not connected for this mirror |
| 1004 | No mirror with this window id is being mirrored |
| 1005 | Bad step (`line N: …`) — nothing was sent |
| 1006 | No frame received yet |
| 1007 | Cancelled by `release` |
| -600 | Screen Mirror is not running |
| -1743 | Automation permission denied |
| -1708 | Screen Mirror is older than 2.52 and cannot be scripted: update it from the [Mac App Store](https://apps.apple.com/app/apple-store/id1612180624?pt=120794097&ct=github&mt=8) |
| | "runs only on macOS": the server is running on Windows or Linux, where Screen Mirror can't run |
| | "connected, but Screen Mirror has no window open": the device is plugged in but not shown, for example because Screen Mirror's free trial has ended |

If Screen Mirror's interface version is not 1, every tool fails with an error that starts
with `INCOMPATIBLE`, says no tool will work, names both versions, and says whether Screen
Mirror or screenmirror-mcp needs updating.

Errors come back as tool results with `isError: true` and a sentence saying what to do,
not as protocol errors, so the agent can act on them.

## Driving a mirrored phone

What follows was learned against real devices and still holds; the skill in
[`skills/drive-mirrored-phone`](skills/drive-mirrored-phone/SKILL.md) is the short version
for agents.

**Use the keyboard when you can.** iOS takes hardware-keyboard shortcuts: `cmd+h` goes
home from anywhere, `cmd+space` opens Spotlight with its field focused, and typing an app's
name then `return` opens it. None of it needs aiming.

**The pointer does not move deterministically, so the agent has to look.** The device
integrates relative movement and applies its own acceleration and tracking speed, so the
same `dx dy` lands in different places — a pointer commanded to x=196 was once observed at
x≈113. On an iPhone X, one unit travelled about 1.1 px with no button held, 0.85 px while
drawing a straight line and 0.77 px on curves; speed, step size and the phone's
tracking-speed setting all change it, and an edge swallows movement entirely. The server
never reports where the pointer is, and its results say only what was sent. The agent using
it must confirm the position by its own means — a screenshot — before every press that has
to land somewhere, and correct until the pointer is on target. A measured ratio is a guess
for the next move, not a substitute for looking. The server instructions and the `play`
description say this to every client; the skill says it at length.

**Screenshot right after moving.** iOS hides an idle pointer after about 4–5 seconds, so a
screenshot that trails its movement shows an empty screen, which could equally mean the
pointer is idle, off screen, or AssistiveTouch is off.

**At an edge, movement does nothing and reports success.** It is the one failure that looks
exactly like success; when nothing moved, suspect the edge. A very large move
(`mouse up -3000 -3000`) pins the pointer in the top-left corner, the only position
reachable without seeing it — useful for recovering a lost pointer.

**Recognise the pointer by moving it.** It is a blue arrow on one device and a grey circle
on another. Diffing two screenshots finds it only in a still app; in anything animated,
move it a long way and look for the shape that moved by that much.

**Drag in one script.** Staying pressed across several legs (`mouse left` lines) avoids
re-aiming between them, and a short `wait` before `mouse up` stops momentum carrying the
content on.

**Scrolling from rest takes more than continuing.** A small scroll can do nothing on an
idle list, then work once a larger one has got it going. There is no fixed minimum: on an
iPhone 7, one `scroll -10` barely moved Settings and four in a row reached the top.
Negative `scroll` moves toward the top of the content. `hscroll` does not turn Home
screen pages; drag for that.

**A held key turns typing into shortcuts.** If keystrokes start acting like shortcuts,
call `release`. The server also releases every mirror it played to when it exits.

## Development

```bash
# protocol smoke test
printf '%s\n%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"smoke","version":"1"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' | node server.js
```

```bash
npm run reference     # regenerate docs/REFERENCE.md
npm run check         # offline checks: protocol, macOS guard, versions, npm contents, links
```

```bash
npm run pack:mcpb     # sync versions and build dist/screenmirror-mcp-<version>.mcpb
```

```bash
claude plugin validate .   # check the Claude Code plugin manifest
```

The version lives in `package.json`; `npm run sync-version` copies it into
`manifest.json` and `.claude-plugin/`. See [CONTRIBUTING.md](CONTRIBUTING.md) for the
project's conventions.

## Feedback and support

- **Bugs and feature requests**: [GitHub Issues](https://github.com/toolbunch/screenmirror-mcp/issues).
- **Questions, comments and anything private**: email **tools@toolbunch.com**.
- **Security problems**: email, not a public issue. See [SECURITY.md](SECURITY.md).

Changes in each version are in [CHANGELOG.md](CHANGELOG.md).

## License

MIT License: see [LICENSE](LICENSE). Copyright 2026 Toolbunch LLC. Screen Mirror itself is
a separate app, from the
[Mac App Store](https://apps.apple.com/app/apple-store/id1612180624?pt=120794097&ct=github&mt=8), and is
not covered by this license.

Screen Mirror and Toolbunch are names of Toolbunch LLC. The MIT license covers this code, not
those names: a fork must use a name of its own.

Made by [Toolbunch LLC](https://toolbunch.com) · tools@toolbunch.com
