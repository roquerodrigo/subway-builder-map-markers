#!/usr/bin/env node
// Evaluate a JS expression inside the running Subway Builder renderer over the
// Chrome DevTools Protocol, and print the JSON result. Use it to inspect the
// live game (the API surface, the store, station state) instead of reading the
// obfuscated bundle. See docs/inspecting-the-game.md.
//
//   npm run debug                                  # launch the game with the CDP port
//   node scripts/cdp-eval.mjs 'Object.keys(window.SubwayBuilderAPI)'
//   node scripts/cdp-eval.mjs 'window.__subwayBuilder_storeCallbacks__.getState().stations.length'
//
// To run a whole script file instead of one expression, pass --file:
//   node scripts/cdp-eval.mjs --file path/to/snippet.js
//
// Port: SB_DEBUG_PORT (default 9222) — must match the port `npm run debug` used.
// Requires Node 22+ (global WebSocket).

import { readFileSync } from 'node:fs';

import { environmentValue } from './environment.mjs';
import { recordOf } from './unknown-record.mjs';

const PORT = environmentValue('SB_DEBUG_PORT', '9222');
const args = process.argv.slice(2);

let expression;
if (args[0] === '--file') {
  // Run the file body verbatim (it should evaluate to a value, e.g. an IIFE).
  expression = readFileSync(args[1], 'utf8');
} else if (args[0]) {
  // Wrap a bare expression so any value comes back JSON-serialized.
  expression = `(()=>{try{return JSON.stringify(${args[0]});}catch(e){return "ERR: "+e.message;}})()`;
} else {
  console.error("usage: cdp-eval.mjs '<js expression>'   |   cdp-eval.mjs --file <path>");
  process.exit(1);
}

/** @type {unknown} */
let targets;
try {
  targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
} catch {
  console.error(`no CDP endpoint on :${PORT} — is the game running via \`npm run debug\`?`);
  process.exit(1);
}
const pages = (Array.isArray(targets) ? targets : [])
  .map((target) => recordOf(target))
  .filter((target) => target.type === 'page');
const page = pages.find((target) => String(target.url).includes('index.html')) ?? pages[0];
if (page === undefined) {
  console.error('no renderer page target found');
  process.exit(1);
}

const ws = new WebSocket(String(page.webSocketDebuggerUrl));
let lastId = 0;
/** @type {Map<unknown, (reply: Readonly<Record<string, unknown>>) => void>} */
const pending = new Map();
/**
 * @param {string} method
 * @param {object} [params]
 * @returns {Promise<Readonly<Record<string, unknown>>>} the whole reply
 */
const send = (method, params) =>
  new Promise((resolve) => {
    const id = ++lastId;
    pending.set(id, resolve);
    ws.send(
      JSON.stringify({
        id,
        method,
        params,
      }),
    );
  });
ws.addEventListener('message', (event) => {
  const reply = recordOf(JSON.parse(String(event.data)));
  pending.get(reply.id)?.(reply);
  pending.delete(reply.id);
});
await new Promise((resolve) => {
  ws.addEventListener('open', resolve);
});
await send('Runtime.enable');
const { result } = await send('Runtime.evaluate', {
  awaitPromise: true,
  expression,
  returnByValue: true,
});
const value = recordOf(recordOf(result).result).value;
console.log(value === undefined ? JSON.stringify(result, null, 2) : value);
ws.close();
