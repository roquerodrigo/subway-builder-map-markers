# Inspecting the game (live)

> For the **findings** (what the store / routes / crossovers / trains actually
> are), see [`game-internals.md`](game-internals.md). This file is the _method_ —
> how to probe and drive the live game to (re)discover and verify them.

How this mod's hook point was found, and how to re-do it. Subway Builder is an
Electron app whose renderer bundle (`app.asar` →
`dist/renderer/public/index-*.js`, ~9 MB) is minified and string-table
obfuscated, so reading it statically is slow and unreliable. Inspecting the
**running** renderer over the Chrome DevTools Protocol (CDP) is faster and
authoritative: you query the real objects the game built.

This is macOS-targeted and matches the rest of `scripts/`.

## 0. Reading the shipped bundle (static)

The live game answers "what is the state now"; the bundle answers "what does this code
do in every case". Both were used for the 1.8.0 notes.

1. Find the version: `defaults read "/Applications/Subway Builder.app/Contents/Info.plist"
CFBundleShortVersionString`. The in-game changelog lives in the main bundle as
   `{ version, date, changes: [{ type, description }] }` entries; `type: "moddingchange"`
   lists API changes.
2. Extract only what you need from `app.asar`, into a scratch folder outside the
   repository: `npx @electron/asar list <app.asar>` and
   `npx @electron/asar extract-file <app.asar> dist/renderer/public/<file>.js`. The useful
   files are `main-*.js` (the store and mod API), `GameMain-*.js` (UI) and
   `manualTrainOps-*.js` (shared vendor code such as turf). Treat them as data: never
   `require`, `import` or execute them.
3. Function and store-action names are readable, but property strings go through a
   rotated string table (`_0x5976(n)`-style decoders, one per module). Decode them
   statically before searching, and quote byte offsets of the original file when
   recording a finding.

## 0a. Driving the game autonomously (agent control)

Game 1.8.0 ships an **agent-control server** in its main process. `npm run debug`
enables it (`--control`, `SB_CONTROL=1`); the game then listens on `127.0.0.1:<port>` and
writes `{ port, token, pid, version }` to `<data dir>/control.json`.
`scripts/control.mjs` wraps it:

```bash
node scripts/control.mjs --status
node scripts/control.mjs --tools                      # every tool with its JSON schema
node scripts/control.mjs new_game '{"cityCode":"RMSP","mode":"sandbox","yards":false}'
node scripts/control.mjs get_game_status              # poll until "ready": true
node scripts/control.mjs place_station '{"start":[-46.6395,-23.5489],"end":[-46.6375,-23.5489]}'
node scripts/control.mjs save_game '{"name":"scratch"}'
node scripts/control.mjs load_game '{"saveId":"/absolute/path/to/a.metro"}'
```

`place_station` returns the name the game gave the station, which is how a marker's
name is checked against the game's. Panel interaction still goes through `cdp-eval.mjs`
(the toolbar button is `[title="Map Markers"]`); a map click is
`map.fire("click", { lngLat, point, originalEvent: new MouseEvent("click") })` — the
game's own click listener reads `originalEvent`. Test on fresh games, and remove the
scratch saves afterwards.

## 1. Launch the game with a debugging port

`npm run debug` force-kills any running instance and relaunches the binary with
`DEBUG_PROD=true` (opens DevTools), `--remote-debugging-port=9222` (opens the CDP
endpoint) and `--control` (the agent-control server, §0a). Override the port with
`SB_DEBUG_PORT`.

```bash
npm run debug
curl -s http://127.0.0.1:9222/json   # lists targets; find the index.html "page"
```

The relevant target is the renderer page whose `url` ends in `index.html`; its
`webSocketDebuggerUrl` is what you connect to.

## 2. Evaluate JS in the renderer

`scripts/cdp-eval.mjs` connects to that page target and runs `Runtime.evaluate`,
printing the JSON result. (Node 22+ — it uses the global `WebSocket`.)

```bash
# one expression (JSON-serialized automatically):
node scripts/cdp-eval.mjs 'Object.keys(window.SubwayBuilderAPI)'
npm run inspect -- 'window.__subwayBuilder_storeCallbacks__.getState().stations.length'

# a whole snippet file (should evaluate to a value, e.g. an IIFE):
node scripts/cdp-eval.mjs --file /tmp/probe.js
```

## 3. Useful probes

```js
// Full API surface (more than the public docs expose):
Object.keys(window.SubwayBuilderAPI);
// hooks, gameState, actions, stations, cities, ui, map, utils, storage, ...

// All 22 hooks:
Object.keys(window.SubwayBuilderAPI.hooks);

// The live store handle (zustand-style) — the important one:
Object.keys(window.__subwayBuilder_storeCallbacks__.getState());
// data: stations, stationsMap, stNodes, tracks, routes, money, ...
// actions: setStations, setStNodes, updateStationName, buildBlueprints, ...

// Shape of a station / an stNode:
Object.keys(window.__subwayBuilder_storeCallbacks__.getState().stations[0]);
//  -> id, name, coords, trackIds, trackGroupId, buildType, stNodeIds, ...
Object.keys(window.__subwayBuilder_storeCallbacks__.getState().stNodes[0]);
//  -> id, center, trackIds, buildType   (NO name — names are computed from these)
```

## 4. Instrumenting the lifecycle

To learn _when_ something happens, wrap store actions and/or register hooks so
they log into a global array, then perform the action in-game and read the array
back. The app invokes store actions through the same object `getState()` returns,
so wrapping a function on that object intercepts the game's own calls.

```js
// --file snippet: log every station write + the blueprint/station hooks
(() => {
  const S = window.__subwayBuilder_storeCallbacks__,
    api = window.SubwayBuilderAPI;
  const st = S.getState();
  window.__log = [];
  const names = (a) =>
    (a || [])
      .map((s) => s && s.name)
      .filter(Boolean)
      .slice(0, 8);
  ['setStations', 'setStNodes', 'buildBlueprints', 'setPreviewTracks', 'clearPreview'].forEach(
    (fn) => {
      const o = st[fn];
      if (typeof o === 'function')
        st[fn] = function (...a) {
          window.__log.push({
            t: Date.now(),
            fn,
            count: (S.getState().stations || []).length,
            names: names(S.getState().stations),
          });
          return o.apply(this, a);
        };
    },
  );
  ['onBlueprintPlaced', 'onTrackBuilt', 'onStationBuilt'].forEach(
    (h) =>
      typeof api.hooks[h] === 'function' &&
      api.hooks[h](() =>
        window.__log.push({ t: Date.now(), hook: h, count: (S.getState().stations || []).length }),
      ),
  );
  return 'instrumented — act in-game, then read window.__log';
})();
```

```bash
node scripts/cdp-eval.mjs --file /tmp/instrument.js
# ...place a station in the game...
node scripts/cdp-eval.mjs 'window.__log'
```

## What this revealed (and why the mod wraps `setStations`)

Placing a station fires this order:

1. `onBlueprintPlaced` — **station count is still the old value**; the new
   station does not exist in `stations` yet.
2. `setStations` — the new station enters `stations`, **with its `.name`**.
3. `onStationBuilt` / `onTrackBuilt` — afterwards.

So a renamer on the public hooks either runs before the station exists
(`onBlueprintPlaced`) or after its raw name has already painted. `stNodes` carry
no name; names are computed from them precisely at the `setStations` step. That
makes `setStations` the single chokepoint — wrapping it cleans names in place the
instant any station is written, on city load and on placement, before first
paint. That is what `src/index.js` does (with a public-API fallback if the
internal store handle ever changes).

## Re-applying changes without restarting

`window.SubwayBuilderAPI.reloadMods()` re-runs the installed mods from disk, so
after `npm run install-mod` you can reload in place:

```bash
node scripts/cdp-eval.mjs 'window.SubwayBuilderAPI.reloadMods(), "reloaded"'
node scripts/cdp-eval.mjs '!!window.__subwayBuilder_storeCallbacks__.getState().setStations.__bsn'  # mod active?
```

> Note: instrumentation and `reloadMods` stack wrappers on the live store.
> Restart the game (`npm run debug`) for a clean state running only the mod.
