#!/usr/bin/env node
// ScreenMirrorMCP: an MCP server (stdio, no dependencies) that drives a phone mirrored in
// the Screen Mirror app through Screen Mirror's own AppleScript commands:
//   interface version | list mirrors | play <window id> steps <text> | screenshot <window id> | release <window id>
// stdout carries the protocol; everything else goes to stderr.

'use strict';

const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const VERSION = require('./package.json').version;
const APP_ID = 'com.toolbunch.screenmirror';
// The Screen Mirror `interface version`s (commands and step language) this server speaks.
// Any other is refused before anything is sent. Add one only after checking every change
// it made to the commands and the step language.
const INTERFACES = [1];
const MAX_TEXT = 2000;
// Screen Mirror is a Mac app and this server reaches it through osascript. On any other
// platform the server still starts and lists its tools, so the client connects and the agent
// can tell the user why, but every call fails with this message and nothing is run.
const MAC = process.platform === 'darwin';
const NOT_MAC = `Screen Mirror MCP runs only on macOS, where the Screen Mirror app runs; this computer is ${process.platform}. Nothing was sent. Tell the user to install it on a Mac.`;

function log(msg) {
  process.stderr.write(`${new Date().toISOString()} [screenmirror-mcp] ${msg}\n`);
}

class ToolError extends Error {}

// ---------------------------------------------------------------------------------------
// AppleScript bridge. Values go in through argv, never spliced into the script source.
// Commands use raw event codes from Screen Mirror's sdef rather than its terminology, so the
// scripts compile whichever copy of Screen Mirror LaunchServices would pick (an older copy
// without the dictionary makes `play … steps …` a syntax error) and go to the running one.

const RUNNING_CHECK = `if not (application id "${APP_ID}" is running) then error "Screen Mirror is not running." number -600`;

const SCRIPTS = {
  list: `on run argv
  ${RUNNING_CHECK}
  tell application id "${APP_ID}"
    set out to ((«event SMirIfVr») as text) & linefeed
    repeat with m in («event SMirLsMr»)
      set out to out & (name of m) & tab & («class SMwi» of m) & tab & («class SMct» of m) & linefeed
    end repeat
  end tell
  return out
end run`,
  play: `on run argv
  ${RUNNING_CHECK}
  tell application id "${APP_ID}"
    with timeout of ((item 3 of argv) as integer) seconds
      «event SMirPlay» ((item 1 of argv) as integer) given «class SMst»:(item 2 of argv)
    end timeout
  end tell
  return ""
end run`,
  screenshot: `on run argv
  ${RUNNING_CHECK}
  tell application id "${APP_ID}"
    set png to «event SMirShot» ((item 1 of argv) as integer)
  end tell
  set f to open for access (POSIX file (item 2 of argv)) with write permission
  try
    set eof f to 0
    write png to f
    close access f
  on error msg number n
    close access f
    error msg number n
  end try
  return ""
end run`,
  release: `on run argv
  ${RUNNING_CHECK}
  tell application id "${APP_ID}"
    «event SMirRlse» ((item 1 of argv) as integer)
  end tell
  return ""
end run`,
};

// What to tell the agent for each error number osascript reports.
const ERRORS = {
  1001: 'Another play is still running on this mirror. Wait for it, or call release to stop it.',
  1002: 'The user has control of this mirror. Ask them to let go, then try again.',
  1003: 'Screen Mirror has no control connection to this device. Ask the user to connect control (Bluetooth) in Screen Mirror.',
  1004: 'That mirror is not being mirrored now. Call list_mirrors.',
  1006: 'No frame has arrived from this mirror yet. Wait a moment and try again.',
  1007: 'Cancelled by release.',
  '-600': 'Screen Mirror is not running. Ask the user to open it and start mirroring.',
  '-1743': 'macOS has not allowed this app to control Screen Mirror. Ask the user to turn it on in System Settings > Privacy & Security > Automation (under the app that runs this server), then try again.',
  '-1708': 'INCOMPATIBLE: Screen Mirror is older than 2.52 and cannot be scripted, so no tool will work until it is updated. Nothing was sent. Stop and tell the user to update Screen Mirror from the Mac App Store.',
  '-2741': 'INCOMPATIBLE: Screen Mirror is older than 2.52 and cannot be scripted, so no tool will work until it is updated. Nothing was sent. Stop and tell the user to update Screen Mirror from the Mac App Store.',
  '-1712': 'Screen Mirror did not answer in time.',
};

function osa(name, args = [], timeoutSec = 30) {
  return new Promise((resolve, reject) => {
    // `--` ends osascript's options, so an argument such as -1 isn't read as one.
    execFile('/usr/bin/osascript', ['-e', SCRIPTS[name], '--', ...args.map(String)],
      { timeout: (timeoutSec + 5) * 1000, maxBuffer: 1 << 20 },
      (err, stdout, stderr) => {
        if (!err) return resolve(stdout.replace(/\n$/, ''));
        if (err.killed) return reject(new ToolError(ERRORS['-1712']));
        const text = String(stderr || err.message).trim();
        const m = text.match(/\((-?\d+)\)\s*$/);
        const code = m ? m[1] : null;
        // Keep Screen Mirror's own message: for a bad step (1005) it names the line.
        const detail = text.replace(/^.*?execution error:\s*/s, '').replace(/\s*\(-?\d+\)\s*$/, '');
        if (code === '1005') return reject(new ToolError(`Bad step script, nothing was sent: ${detail.replace(/^.*?got an error:\s*/, '')}`));
        reject(new ToolError(ERRORS[code] ? `${ERRORS[code]} (${code})` : detail));
      });
  });
}

/** Every tool that reaches a mirror lists them first, so the interface check lives here. */
async function listMirrors() {
  const [version, ...lines] = (await osa('list')).split('\n');
  checkInterface(Number(version));
  return lines.filter(Boolean).map((line) => {
    const [name, id, control] = line.split('\t');
    // A device that is connected but has no window on screen reports a negative id (-1), for
    // example when Screen Mirror's trial has ended. Only a positive id is a mirror.
    const windowId = Number(id) > 0 ? Number(id) : 0;
    const mirror = { name, window_id: windowId, mirrored: windowId !== 0, control: control === 'true' };
    if (Number(id) < 0) mirror.connected_without_window = true;
    return mirror;
  });
}

function checkInterface(version) {
  if (INTERFACES.includes(version)) return;
  const update = version > Math.max(...INTERFACES) ? 'screenmirror-mcp' : 'Screen Mirror (Mac App Store)';
  throw new ToolError(`INCOMPATIBLE: this Screen Mirror cannot be driven by this server, so no tool will work until ${update} is updated. Screen Mirror's scripting interface is version ${version}; screenmirror-mcp ${VERSION} speaks ${INTERFACES.join(', ')}. Nothing was sent. Stop and tell the user to update ${update}.`);
}

/** For devices that are connected but have no mirror window open. */
function windowless(list) {
  const names = list.map((m) => m.name).join(', ');
  return `${names} ${list.length === 1 ? 'is' : 'are'} connected, but Screen Mirror has no window open for ${list.length === 1 ? 'it' : 'them'}, so nothing can be sent. Ask the user to open the device in Screen Mirror. If Screen Mirror says its free trial has ended, the user has to buy it in the Mac App Store first: https://apps.apple.com/app/apple-store/id1612180624?pt=120794097&ct=github&mt=8`;
}

/** A mirror by window id or name; with none given, the only one being mirrored. */
async function resolveMirror(arg) {
  const all = await listMirrors();
  const live = all.filter((m) => m.mirrored);
  const names = (list) => list.map((m) => `${m.name} (${m.window_id})`).join(', ');
  if (arg === undefined || arg === null || arg === '') {
    if (live.length === 1) return live[0];
    if (live.length === 0) {
      const hidden = all.filter((m) => m.connected_without_window);
      if (hidden.length) throw new ToolError(windowless(hidden));
      throw new ToolError(`No device is being mirrored. Ask the user to start mirroring in Screen Mirror.${all.length ? ` Known mirrors: ${all.map((m) => m.name).join(', ')}.` : ''}`);
    }
    throw new ToolError(`Several devices are mirrored; pass mirror as one of: ${names(live)}.`);
  }
  const s = String(arg).trim();
  const found = live.find((m) => String(m.window_id) === s)
    || all.find((m) => m.name.toLowerCase() === s.toLowerCase());
  if (!found) throw new ToolError(`No mirror "${s}". Mirrored now: ${names(live) || 'none'}.`);
  if (found.connected_without_window) throw new ToolError(windowless([found]));
  if (!found.mirrored) throw new ToolError(`${found.name} is not being mirrored now. Ask the user to start mirroring it.`);
  return found;
}

const playedTo = new Set();

async function play(mirror, steps) {
  // Generous timeout: the waits in the script plus time to send each report.
  const waits = [...steps.matchAll(/^\s*wait\s+(\d+)/gim)].reduce((t, m) => t + Number(m[1]), 0);
  const lines = steps.split('\n').length;
  playedTo.add(mirror.window_id);
  await osa('play', [mirror.window_id, steps, Math.ceil(30 + waits / 1000 + lines * 0.05)],
    Math.ceil(30 + waits / 1000 + lines * 0.05));
}

// ---------------------------------------------------------------------------------------
// Keys: US-ANSI Mac virtual key codes.

const KEYCODES = {
  a: 0, s: 1, d: 2, f: 3, h: 4, g: 5, z: 6, x: 7, c: 8, v: 9,
  b: 11, q: 12, w: 13, e: 14, r: 15, y: 16, t: 17,
  1: 18, 2: 19, 3: 20, 4: 21, 6: 22, 5: 23, '=': 24, 9: 25, 7: 26,
  '-': 27, 8: 28, 0: 29, ']': 30, o: 31, u: 32, '[': 33, i: 34, p: 35,
  l: 37, j: 38, "'": 39, k: 40, ';': 41, '\\': 42, ',': 43, '/': 44,
  n: 45, m: 46, '.': 47, '`': 50,
  return: 36, tab: 48, space: 49, delete: 51, escape: 53,
  forwarddelete: 117, home: 115, end: 119, pageup: 116, pagedown: 121,
  left: 123, right: 124, down: 125, up: 126, capslock: 57,
  f1: 122, f2: 120, f3: 99, f4: 118, f5: 96, f6: 97, f7: 98, f8: 100,
  f9: 101, f10: 109, f11: 103, f12: 111, f13: 105, f14: 107, f15: 113,
};
const ALIASES = {
  enter: 'return', backspace: 'delete', del: 'forwarddelete', esc: 'escape',
  pgup: 'pageup', pgdn: 'pagedown', arrowleft: 'left', arrowright: 'right',
  arrowup: 'up', arrowdown: 'down', ' ': 'space', '\n': 'return', '\t': 'tab',
};
const SHIFTED = {
  '~': '`', '!': '1', '@': '2', '#': '3', $: '4', '%': '5', '^': '6', '&': '7',
  '*': '8', '(': '9', ')': '0', _: '-', '+': '=', '{': '[', '}': ']', '|': '\\',
  ':': ';', '"': "'", '<': ',', '>': '.', '?': '/',
};
const MODIFIERS = {
  cmd: 'command', command: 'command', meta: 'command', shift: 'shift',
  option: 'option', opt: 'option', alt: 'option', ctrl: 'control', control: 'control',
  rcmd: 'rcommand', rcommand: 'rcommand', rshift: 'rshift', roption: 'roption',
  ralt: 'roption', rctrl: 'rcontrol', rcontrol: 'rcontrol',
};

/** A key name or single character -> [keycode, implied modifiers]. */
function resolveKey(key) {
  let k = [...key].length === 1 ? key : key.trim().toLowerCase();
  k = ALIASES[k] ?? k;
  if (k in KEYCODES) return [KEYCODES[k], []];
  if (/^[A-Z]$/.test(k)) return [KEYCODES[k.toLowerCase()], ['shift']];
  if (k in SHIFTED) return [KEYCODES[SHIFTED[k]], ['shift']];
  return null;
}

/** 'cmd+shift+a' -> [keycode, ['command', 'shift']]. A literal '+' works as the key too. */
function parseCombo(combo) {
  const s = combo.trim();
  if (!s) throw new ToolError('Empty key combo.');
  let mods; let key;
  if (s === '+') { mods = []; key = '+'; }
  else if (s.endsWith('+')) { mods = s.slice(0, -1).split('+').filter(Boolean); key = '+'; }
  else { const parts = s.split('+'); key = parts.pop(); mods = parts; }
  const resolved = resolveKey(key);
  if (!resolved) throw new ToolError(`Unknown key "${key}" in "${combo}".`);
  const out = [];
  for (const raw of [...mods, ...resolved[1]]) {
    const m = MODIFIERS[raw.trim().toLowerCase()];
    if (!m) throw new ToolError(`Unknown modifier "${raw}" in "${combo}". Use cmd, shift, option, ctrl.`);
    if (!out.includes(m)) out.push(m);
  }
  return [resolved[0], out];
}

/** Step lines for one keystroke. Modifiers go down before the key and up after it, each in
 *  its own report, so the device never sees the key released together with its modifier. */
function strokeSteps(code, mods) {
  if (!mods.length) return [`keys ${code}`, 'keys none'];
  const m = mods.join(' ');
  return [`keys ${m}`, `keys ${m} ${code}`, `keys ${m}`, 'keys none'];
}

// ---------------------------------------------------------------------------------------
// Tools

const mirrorProp = {
  mirror: {
    type: 'string',
    description: 'Window id or device name from list_mirrors. Omit when one device is mirrored.',
  },
};

const tools = [
  {
    name: 'list_mirrors',
    description: 'List the devices Screen Mirror knows: name, window_id (0 when not mirrored now) and control (true when input can be sent now).',
    inputSchema: { type: 'object', properties: {} },
    run: async () => JSON.stringify(await listMirrors(), null, 2),
  },
  {
    name: 'screenshot',
    description: 'The mirrored screen as an image. The only tool that observes: take one after acting to see what happened. The status-bar time (9:41, Apple\'s demo time) is not the real time; if you need the time, use the computer\'s clock or open the device\'s Clock app.',
    inputSchema: {
      type: 'object',
      properties: {
        ...mirrorProp,
        max_size: { type: 'integer', default: 1200, description: 'Longest edge in pixels; 0 for the full device resolution.' },
      },
    },
    run: async (a, mirror) => {
      const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'smmcp-')), 'shot.png');
      try {
        await osa('screenshot', [mirror.window_id, file]);
        const full = fs.readFileSync(file);
        const size = (b) => `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
        const max = a.max_size ?? 1200;
        if (max > 0) {
          await new Promise((res, rej) => execFile('/usr/bin/sips', ['-Z', String(max), file],
            (err) => (err ? rej(err) : res())));
        }
        const png = fs.readFileSync(file);
        return {
          content: [
            { type: 'text', text: `${mirror.name}: ${size(png)}${max > 0 ? ` (device ${size(full)})` : ''}` },
            { type: 'image', data: png.toString('base64'), mimeType: 'image/png' },
          ],
        };
      } finally {
        fs.rmSync(path.dirname(file), { recursive: true, force: true });
      }
    },
  },
  {
    name: 'play',
    description: `Send a step script to the device; returns once the last step is sent. One step per line, each the full state of one report (press and release follow from the change between lines):
mouse <buttons> <dx> <dy> [scroll <n>] [hscroll <n>]   buttons: up, left, right, middle, left+right; dx/dy relative
keys <modifiers and key codes> | keys none   modifiers: command shift option control (r-prefixed for right); up to 6 Mac virtual key codes
system <names> | system none   back menu home globe search previous playpause next mute volumedown volumeup power brightnessdown brightnessup
wait <ms>
release
Tap: "mouse left 0 0" then "mouse up 0 0". Home: "system home" then "system none". Movement is not deterministic: never work out where the pointer is from the numbers sent. Screenshot to confirm it is on target before any press.`,
    inputSchema: {
      type: 'object',
      properties: { ...mirrorProp, steps: { type: 'string', description: 'The step script.' } },
      required: ['steps'],
    },
    prepare: (a) => {
      if (typeof a.steps !== 'string' || !a.steps.trim()) throw new ToolError('steps is empty.');
    },
    run: async (a, mirror) => {
      await play(mirror, a.steps);
      const n = a.steps.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#')).length;
      return `Sent ${n} step${n === 1 ? '' : 's'} to ${mirror.name}.`;
    },
  },
  {
    name: 'type_text',
    description: 'Type text on the device keyboard (US layout; newline is Return). Needs a text field focused on the device.',
    inputSchema: {
      type: 'object',
      properties: { ...mirrorProp, text: { type: 'string' } },
      required: ['text'],
    },
    prepare: (a) => {
      const text = String(a.text ?? '');
      if (!text) throw new ToolError('text is empty.');
      if (text.length > MAX_TEXT) throw new ToolError(`text is longer than ${MAX_TEXT} characters; send it in parts.`);
      const steps = [];
      for (const ch of text.replace(/\r\n?/g, '\n')) {
        const r = resolveKey(ch);
        if (!r) throw new ToolError(`Cannot type ${JSON.stringify(ch)}: not on a US keyboard. Nothing was sent.`);
        steps.push(...strokeSteps(r[0], r[1].map((m) => MODIFIERS[m])));
      }
      return { text, steps: steps.join('\n') };
    },
    run: async (a, mirror, { text, steps }) => {
      await play(mirror, steps);
      return `Typed ${[...text].length} characters on ${mirror.name}.`;
    },
  },
  {
    name: 'press_keys',
    description: 'Press keys or combos in order, e.g. ["cmd+space"], ["return"], ["cmd+shift+3"]. Keys: letters, digits, symbols, return tab space delete escape forwarddelete home end pageup pagedown left right up down f1-f15. For the device\'s Home, volume or other system buttons use play with "system".',
    inputSchema: {
      type: 'object',
      properties: {
        ...mirrorProp,
        keys: { type: 'array', items: { type: 'string' }, minItems: 1 },
        repeat: { type: 'integer', default: 1, minimum: 1, maximum: 100, description: 'Times to press the whole sequence.' },
      },
      required: ['keys'],
    },
    prepare: (a) => {
      const keys = Array.isArray(a.keys) ? a.keys : [a.keys];
      const repeat = Math.max(1, Math.min(100, Number(a.repeat ?? 1) || 1));
      const once = keys.flatMap((k) => strokeSteps(...parseCombo(String(k))));
      return { keys, repeat, steps: Array(repeat).fill(once.join('\n')).join('\n') };
    },
    run: async (a, mirror, { keys, repeat, steps }) => {
      await play(mirror, steps);
      return `Pressed ${keys.join(', ')}${repeat > 1 ? ` x${repeat}` : ''} on ${mirror.name}.`;
    },
  },
  {
    name: 'release',
    description: 'Release every key, modifier, system key and mouse button, and stop any play still running.',
    inputSchema: { type: 'object', properties: { ...mirrorProp } },
    queued: false, // jumps the mirror's queue so it can stop a play that is still running
    run: async (a, mirror) => {
      await osa('release', [mirror.window_id]);
      return `Released everything on ${mirror.name}.`;
    },
  },
];

const INSTRUCTIONS = `Drives an iPhone or iPad mirrored in the Screen Mirror app. Start with list_mirrors and screenshot. Then act with press_keys, type_text or play (mouse, system keys and anything else), and screenshot again: apart from screenshot, results say what was SENT, never what happened.

THE POINTER DOES NOT MOVE DETERMINISTICALLY. Movement is relative, and the device applies its own acceleration and sensitivity, so the same dx/dy lands in different places depending on speed, step size, whether a button is held, and screen edges (which absorb movement silently). Nothing here reports where the pointer is. Never compute its position from what you sent: confirm it yourself, with a screenshot, before every press that has to land somewhere (a tap, the start of a drag or stroke), and correct until it is there. Take that screenshot right after moving, because iOS hides an idle pointer after a few seconds. The pointer needs AssistiveTouch on the device (Settings > Accessibility > Touch); this server cannot check it.`;

// ---------------------------------------------------------------------------------------
// MCP over stdio: newline-delimited JSON-RPC 2.0.

function send(msg) { process.stdout.write(`${JSON.stringify(msg)}\n`); }

const byName = Object.fromEntries(tools.map((t) => [t.name, t]));

// Calls to one mirror run one at a time, in the order they arrived, so their scripts never
// interleave on the device; calls to different mirrors run in parallel. A call's mirror is
// resolved before it is queued (a name and a window id share one queue), and resolutions
// themselves run in arrival order, so a later call can never overtake an earlier one.
const queues = new Map(); // window_id -> tail of that mirror's chain
let resolving = Promise.resolve();
const inflight = new Set(); // tools/call replies not yet sent, awaited on a clean exit

function resolveInOrder(arg) {
  const p = resolving.then(() => resolveMirror(arg));
  resolving = p.catch(() => {});
  return p;
}

function enqueue(id, fn) {
  const run = (queues.get(id) || Promise.resolve()).then(fn);
  const tail = run.catch(() => {});
  queues.set(id, tail);
  tail.then(() => { if (queues.get(id) === tail) queues.delete(id); });
  return run;
}

async function runTool(tool, a) {
  if (!tool.inputSchema.properties.mirror) return tool.run(a);
  const prepared = tool.prepare ? tool.prepare(a) : undefined; // argument errors need no device
  if (tool.queued === false) return tool.run(a, await resolveMirror(a.mirror), prepared);
  const mirror = await resolveInOrder(a.mirror);
  return enqueue(mirror.window_id, () => tool.run(a, mirror, prepared));
}

async function callTool(params) {
  const tool = byName[params?.name];
  if (!tool) return { error: { code: -32602, message: `Unknown tool: ${params?.name}` } };
  if (!MAC) return { result: { content: [{ type: 'text', text: NOT_MAC }], isError: true } };
  try {
    const out = await runTool(tool, params.arguments || {});
    const result = typeof out === 'string' ? { content: [{ type: 'text', text: out }] } : out;
    return { result: { ...result, isError: false } };
  } catch (e) {
    if (!(e instanceof ToolError)) log(`${tool.name}: ${e.stack || e}`);
    return { result: { content: [{ type: 'text', text: e.message }], isError: true } };
  }
}

function handle(msg) {
  const { id, method, params } = msg;
  if (method === undefined || id === undefined) return; // response or notification
  const reply = (r) => send({ jsonrpc: '2.0', id, ...r });
  switch (method) {
    case 'initialize':
      log(`client: ${params?.clientInfo?.name ?? '?'} (protocol ${params?.protocolVersion})`);
      return reply({ result: {
        protocolVersion: params?.protocolVersion || '2025-06-18',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'screenmirror-mcp', version: VERSION },
        instructions: INSTRUCTIONS,
      } });
    case 'ping':
      return reply({ result: {} });
    case 'tools/list':
      return reply({ result: { tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } });
    case 'tools/call': {
      const call = callTool(params).then(reply);
      inflight.add(call);
      call.finally(() => inflight.delete(call));
      return;
    }
    default:
      return reply({ error: { code: -32601, message: `Method not found: ${method}` } });
  }
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  let nl;
  while ((nl = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, nl).trim();
    buffer = buffer.slice(nl + 1);
    if (!line) continue;
    let msg;
    try { msg = JSON.parse(line); } catch { send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); continue; }
    for (const m of Array.isArray(msg) ? msg : [msg]) handle(m);
  }
});

// On the way out, release whatever this session played to, so nothing stays held.
let exiting = false;
// stdin closing means the client is done, so let calls in flight answer first; a signal
// means stop now, and release also cancels a play that is still running.
async function shutdown(finishPending) {
  if (exiting) return;
  exiting = true;
  if (finishPending === true) await Promise.allSettled([...inflight]);
  await Promise.all([...playedTo].map((id) => osa('release', [id], 5).catch(() => {})));
  // Exit only once stdout has flushed: a large reply (a screenshot) can still be in the pipe.
  process.stdout.write("", () => process.exit(0));
}
process.stdin.on('end', () => shutdown(true));
for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(sig, () => shutdown(false));
process.stdout.on('error', () => {});

log(`starting v${VERSION}`);
if (!MAC) log(`runs only on macOS (platform: ${process.platform}); every tool call will fail`);
