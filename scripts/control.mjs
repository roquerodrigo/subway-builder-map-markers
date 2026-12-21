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

import { environmentValue } from './environment.mjs';
import { recordOf } from './unknown-record.mjs';

const dataDir = environmentValue(
  'SB_DATA_DIR',
  path.join(os.homedir(), 'Library', 'Application Support', 'metro-maker4'),
);
/** @type {Readonly<Record<string, unknown>>} */
let discovery;
try {
  discovery = recordOf(JSON.parse(readFileSync(path.join(dataDir, 'control.json'), 'utf8')));
} catch {
  console.error('no control.json — launch the game with `npm run debug` (it passes --control)');
  process.exit(1);
}

const [command, rawParams] = process.argv.slice(2);
if (!command) {
  console.error("usage: control.mjs --status | --tools | <tool> ['<json params>']");
  process.exit(1);
}
const port = String(discovery.port);
const headers = {
  Authorization: `Bearer ${String(discovery.token)}`,
  'Content-Type': 'application/json',
};
const base = `http://127.0.0.1:${port}`;

try {
  if (command === '--status') {
    console.log(await (await fetch(`${base}/status`, { headers })).text());
  } else {
    const method = command === '--tools' ? 'list_tools' : command;
    /** @type {unknown} */
    const params = rawParams ? JSON.parse(rawParams) : {};
    const response = await fetch(`${base}/rpc`, {
      body: JSON.stringify({
        method,
        params,
      }),
      headers,
      method: 'POST',
    });
    const reply = recordOf(await response.json());
    const succeeded = Boolean(reply.ok);
    if (!succeeded) {
      console.error(reply.error);
      process.exit(1);
    }
    console.log(JSON.stringify(reply.result, null, 2));
  }
} catch (error) {
  console.error(
    `control server unreachable on :${port} — is the game running via \`npm run debug\`?`,
    error instanceof Error ? error.message : error,
  );
  process.exit(1);
}
