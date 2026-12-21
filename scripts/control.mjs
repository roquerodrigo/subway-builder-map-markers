#!/usr/bin/env node
// Call the game's built-in agent-control server (enabled by `npm run debug`, which
// launches the game with --control). Reads the port and token the game writes to
// <data dir>/control.json.
//
//   node scripts/control.mjs --status
//   node scripts/control.mjs --tools                 # every tool with its input schema
//   node scripts/control.mjs get_game_status
//   node scripts/control.mjs new_game '{"cityCode":"RMSP","mode":"easy","yards":false}'
//
// Data dir: SB_DATA_DIR (default ~/Library/Application Support/metro-maker4).

import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dataDir =
  process.env.SB_DATA_DIR ||
  path.join(os.homedir(), 'Library', 'Application Support', 'metro-maker4');
let discovery;
try {
  discovery = JSON.parse(readFileSync(path.join(dataDir, 'control.json'), 'utf8'));
} catch {
  console.error('no control.json — launch the game with `npm run debug` (it passes --control)');
  process.exit(1);
}

const [command, rawParams] = process.argv.slice(2);
if (!command) {
  console.error("usage: control.mjs --status | --tools | <tool> ['<json params>']");
  process.exit(1);
}
const headers = {
  Authorization: `Bearer ${discovery.token}`,
  'Content-Type': 'application/json',
};
const base = `http://127.0.0.1:${discovery.port}`;

try {
  if (command === '--status') {
    console.log(await (await fetch(`${base}/status`, { headers })).text());
  } else {
    const method = command === '--tools' ? 'list_tools' : command;
    const response = await fetch(`${base}/rpc`, {
      body: JSON.stringify({
        method,
        params: rawParams ? JSON.parse(rawParams) : {},
      }),
      headers,
      method: 'POST',
    });
    const reply = await response.json();
    if (!reply.ok) {
      console.error(reply.error);
      process.exit(1);
    }
    console.log(JSON.stringify(reply.result, null, 2));
  }
} catch (error) {
  console.error(
    `control server unreachable on :${discovery.port} — is the game running via \`npm run debug\`?`,
    error.message,
  );
  process.exit(1);
}
