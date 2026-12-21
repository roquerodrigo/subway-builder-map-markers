# Subway Builder — internals this mod relies on

Everything Map Markers depends on beyond what's obvious from the public modding
API, as of **game 1.8.0**. Read from the shipped renderer bundle and confirmed in the
running game (see [`inspecting-the-game.md`](inspecting-the-game.md)), mirroring the
sibling mod `subway-builder-auto-lines`. Treat it as version-specific and verify with
live probes before trusting it in a new version; "What changed since 1.4" at the end
lists what invalidates older notes.

This mod is deliberately light on internals: it draws its own overlay on the map
and owns its own state. It never edits routes, tracks or trains, so none of the
fragile route/crossover/train machinery the auto-lines mod needs applies here. It
edits **stations** only through one opt-in path — naming a just-placed station after a
nearby marker (§7), off by default.

---

## 1. The map instance — `api.utils.getMap()`

The single most important handle in this mod. `window.SubwayBuilderAPI.utils.getMap()`
returns the live **Mapbox/MapLibre GL** map instance. The mod uses only the
standard GL surface, typed as `GlMap` in `src/shared/game/GlMap.ts`:

- **Overlay drawing** (influence circles): `addSource`, `addLayer`, `getSource`,
  `getLayer`, `setData` on the source, `isStyleLoaded`. Same approach the
  auto-lines preview overlay uses, including the retry-until-style-ready loop.
- **DOM markers**: `getCanvasContainer()` (badges are appended here, exactly like
  the GL libraries' own `Marker`), `project(lngLat) → {x,y}` and
  `unproject([x,y]) → {lng,lat}` to convert between geography and screen pixels,
  `getContainer()` for the pixel origin, and `on('move', …)` to re-project the
  badges every time the map pans/zooms.
- **Interaction**: `dragPan.disable()/enable()` to stop the map panning under a
  marker drag; `once('click', …)` to place a marker where the player clicks;
  `easeTo({center})` to fly to a marker.

**Fetched fresh on every call, never cached.** The game can replace the map
instance on city load; a cached handle goes stale (its `isStyleLoaded()` stuck
false, its canvas container detached). Both layers re-fetch `getMap()` each time,
and the marker layer re-attaches (rebuilds its overlay + moves the `'move'`
listener) whenever it sees a different instance.

**A first draw can land before the style is ready.** `addSource` throws then; the
influence layer retries on a short timer (like the auto-lines overlay) rather than
waiting on a map event that never fires while the map sits idle.

**The game's stations are native `maplibregl-marker` DOM elements** (not just GL
layers): they're children of the **same** `getCanvasContainer()`, positioned, with
**`z-index: 5`** and **`pointer-events: auto`** (they're clickable). So a badge over
a station can only be grabbed if our overlay sits **above z-index 5** — otherwise
the station marker intercepts the pointer.

The overlay's interactivity is therefore **gated on the panel being open**
(`MarkerLayer.setInteractive`, driven by the panel's mount/unmount):

- **Panel open** → overlay `z-index: 10` (above the station markers) and badges
  `pointer-events: auto`, so they're draggable/clickable. The container itself stays
  `pointer-events: none`, so only the badges intercept — the rest of each station
  stays clickable.
- **Panel closed** → overlay `z-index: 3` (below the station markers) and badges
  `pointer-events: none`, so the badges are a **passive visual overlay** that never
  steals a click or gets dragged while the player is editing the map.

(Verified live over CDP: with the panel open, `elementFromPoint` at a station's
pixel returns our badge; toggling the panel flips the overlay between z-index 10 /
`auto` and z-index 3 / `none`.)

---

## 2. Drawing a true 1 km radius

A GL `circle` layer's `circle-radius` is in **screen pixels**, so it would keep one
size on screen instead of one size on the ground. To draw a real 1 km catchment we
generate a **geodesic polygon** (`geodesicCircle`, destination-point formula, 72
points) and render it as a GeoJSON `fill` + `line`. That polygon is real geography,
so it scales correctly with zoom and stays 1 km at any latitude. Each polygon
carries its marker's color as a feature property, so one fill + one line layer
render every circle via data-driven paint (`['get','color']`).

---

## 3. The floating panel (public UI API)

Registered with `api.ui.addFloatingPanel` — a draggable, resizable, game-styled
window whose wrapper is `fixed z-50 pointer-events-auto` bounded to its own rect,
so **the map stays interactive underneath** (essential: the whole point is to drag
markers on the map with the panel open). `addToolbarPanel` is the wrong choice —
it mounts a full-screen `fixed inset-0` modal backdrop that eats the map's
wheel/drag events.

- The button renders in the **`top-bar`** uiComponents location as a
  `<div title="Map Markers">` (not a `<button>` — query the DOM by `[title]`).
- `icon` is a key into the game's lucide icon set; this mod uses **`MapPin`**. An
  unknown key logs and renders nothing (no button), so if the button ever goes missing
  after a game update, the icon key is the first thing to check.
- **Registration is an upsert by id, and every call remounts the panel** — closing it
  if it is open. The game clears every mod's UI on **`onGameEnd`** only (exit to menu,
  quit, an escape-menu load); city load clears nothing. So the panel is registered
  **once per game**: at mod load, and again on the first `onGameInit`/`onGameLoaded`/
  `onCityLoad`/`onMapReady` after an `onGameEnd`. The same hooks still re-sync the map
  layers (`controller.syncToMap()`), since the map instance and the city may both have
  changed.
- The window renders the panel as `render({ width, height: height − 50 })` inside a
  `flex-1 overflow-hidden p-2` box, so **the panel scrolls its own content** (its lists
  are `min-h-0 flex-1 overflow-auto`; those classes exist in 1.8's prebuilt Tailwind).
- **The window geometry persists to `localStorage` under `floating-panel-<id>`**
  (`floating-panel-map-markers` for this mod), shaped `{"x","y","width","height"}`;
  the fixed wrapper is positioned by **inline `left`/`top` px**. A stale saved
  position (a different window size, or a drag past the edge) can restore the
  window **off-screen and out of reach**. `PanelViewport` handles it two ways:
  `clampStoredPanelGeometry()` runs at startup + on the lifecycle hooks to clamp the
  **saved** value into the viewport _before_ the game reads it (so the game's own
  position state stays consistent and a later drag doesn't jump), and
  `ensurePanelOnScreen()` runs on the panel's mount (`useLayoutEffect`) to clamp the
  **live** wrapper — the belt-and-suspenders that guarantees reachability on every
  open. (Verified live: a forced `x:3000` on an 1800-wide viewport is clamped to
  `x:1412` both in storage and on the wrapper.)

---

## 4. Identifying the current game (city code + loaded save)

Markers belong to the game you're playing, so the mod has to know _which_ game that
is. Two reads, both optional — a missing handle only degrades the scoping:

- **City code** — `api.utils.getCityCode()` (public). Also on the internal store as
  `getState().cityCode`, used as a fallback.
- **Loaded save** — `window.__subwayBuilder_storeCallbacks__.getState().currentSaveInfo`
  = `{id, name}`, where `id` is the save file's **full path**. The public API doesn't
  expose it, so this is the one internal read the mod needs.

- **Playthrough** — `api.gameState.getGameSessionId()` (public since 1.8). The game makes
  a fresh id for every new game and every load (in `loadInitialData`, before the save is
  applied), then `loadSave` restores `save.gameSessionId`, and every save writes it. So
  a new game gets a new id, a load gets the saved id, and **"save as" and autosaves keep
  it**: one id per playthrough lineage. A save written before 1.8 has no id and gets a
  new one on each load until it is saved again.

> **The save file alone does not identify a game.** Autosaves write a **new file** every
> ~5 min (`~/Documents/SubwayBuilder/saves/_auto__<ts>_<uuid>.metro`) and the game
> reopens the **newest** one on restart, so the loaded path differs between sessions
> for the same campaign. `currentSaveInfo` reflects the **loaded** file and does
> **not** update on autosave. Section 6 is how the mod works around this; the session
> id is what finally ties the files of one game together.

**Lifecycle hooks** (`api.hooks.<name>(callback)`), as they actually behave:

| Hook                     | Behavior                                                                                                                                                          |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `onGameInit()`           | Only on a **brand-new** game. May fire **before the city is known** — don't assume ordering.                                                                      |
| `onGameLoaded(saveName)` | Inside `loadSave`, after the session id is restored. **Late-fire**: registering it re-runs it with the current save, so a mod that starts mid-game still gets it. |
| `onGameSaved(saveName)`  | Fires on autosave too, but `saveName` is then the literal string `"Autosave"` — useless as a key.                                                                 |
| `onCityLoad(cityCode)`   | End of `loadInitialData` — on a load, **before** `loadSave` restores the session id, so the id read there is a throwaway. No replay.                              |
| `onMapReady(map)`        | No replay.                                                                                                                                                        |
| `onGameEnd()`            | Exit to menu, quit, escape-menu load (before its page reload). Clears every mod's UI.                                                                             |

Every hook returns an unsubscribe function. `reloadMods()` clears all hooks and UI and
re-runs the mods, but module state of the previous run (stores, the `setStations`
wrapper) is orphaned rather than torn down.

---

## 5. Persistence — the game's per-mod file, reached over IPC

The board lives in the game's own per-mod storage: **`<appData>/mod-data/<modId>.json`**,
one file per mod, written by the main process. Nothing in the renderer can clear it —
which is the point, since the mod's `localStorage` keys were deleted twice by something
outside the mod (§6).

> **`api.storage` works in 1.8 — through `scoped()`.** Every plain method still starts
> with `if (!(currentModId || explicitId)) return fallback`, and `currentModId` is set
> only while mod code is on the stack (the mod's load, each hook callback), so a call
> from a timer or a map event — where every write this mod makes comes from — is dropped
> with a `console.warn`. `api.storage.scoped()`, called during the load, captures the mod
> id and passes it on every call, and 1.8 unwraps the envelope (`get` returns the value).
> Writes are queued per mod; colliding ids get distinct files and long ids are hashed.

The mod still calls the IPC channels directly, passing its id explicitly, because the
board already lives under `map-markers` and an explicit id keeps it in that file however
the loader resolves the mod's id:

```js
window.electron.invoke('mod-storage-get' | 'mod-storage-set' | 'mod-storage-delete' | 'mod-storage-keys', modId, key?, value?)
```

Each answers with an **envelope**, not the value: `{success, value}` for `get` (no
`value` key at all when absent), `{success, keys}` for `keys`, `{success}` for the rest.
Writing a 337-marker board measured **3 ms**.

`localStorage` (namespaced `subwaybuilder.map-markers.kv.`) is still read, never written:
boards drawn before the move live there, and its keys join `keys()` so a stranded board
is still found. It is also the whole storage if a build ever exposes no `window.electron`.
The mod's **settings** stay in `localStorage` — they're recreatable preferences, and the
repository is synchronous by design.

Writes are debounced (a drag produces many position updates), and reads are
defensive: a malformed or older payload yields an empty set and heals unknown icons
rather than throwing.

---

## 6. Scoping markers to a save

Markers are keyed by the loaded save (`save:<currentSaveInfo.id>`) and mirrored to the
playthrough (`session:<gameSessionId>`) and a per-city cache (`recent:<cityCode>`), each
with its `groups:` twin. The newest autosave is a different file every time, so a save's
own bucket is usually empty on load; the session bucket gives the game continuity, and
the city cache does the same for saves older than the session id. Load order: **own
bucket → session bucket → city cache → newest bucket of this city → empty**.

The session bucket sits **after** the save's own, so loading an older manual save of the
same playthrough still opens the board filed under that file. It is read even for a
brand-new game (`onGameInit`): a session id names one playthrough, so it can't hand over
another game's board. Before 1.8 the city cache was the only continuity, which is why a
second game in the same city used to leak its board into the first game's next
autosave; verified live on 1.8: the old build opened game B's marker in game A's
reopened autosave, the session bucket opens game A's.

The `onCityLoad` sync of a load reads the throwaway id the game makes before restoring
the saved one, and a board seeded there is written under it — an orphan bucket that
nothing reads first. The `onGameLoaded` sync then reloads under the restored id. Orphans
are harmless and cheap (see the quota note below).

A brand-new game (`onGameInit`) starts empty and **stops reading the city cache**, so
it can't inherit the previous game's markers through it. The cache itself is left on
disk: the game that owns it is still one load away.

**`onGameInit` does not mean "new game".** Opening the game to the main menu fires it
with no save loaded, which is exactly what a new game looks like — and it's the state
the game comes back in after a crash. That ambiguity is why the cache is only ignored,
never deleted; `onGameLoaded` then settles it, because a loaded save is by definition
an existing board, and reads resume.

Two related facts make deleting it unrecoverable, not merely inconvenient: the game
keeps **only 2 autosaves per city**, so the `save:<path>` buckets of older autosaves
point at files it will never reopen; and the cache is therefore the only thread holding
a board across sessions. A `save:<path>` bucket, by contrast, is never touched by this
logic — which is what makes it a safe place to restore a board into.

The trade-off this accepts: loading an **old** save that predates the mod (no bucket
of its own) inherits whatever that city last had, rather than opening empty.

### The third step: recovering a stranded board

**The city cache can disappear even though the mod never deletes it.** On 2026-07-25 it
was removed by something outside the mod: the write-ahead log of the renderer's
`localStorage` records a `DEL` of `recent:RMSP` and `groups:recent:RMSP` in the same
batch as the game's own `__localStorage_test__` probe, while the installed build was
1.1.1 — which contains no call to `delete()` at all. No other installed mod touches
`removeItem`, and a normal boot, a crash-and-reopen and a full reload, all with a
tripwire on `Storage.prototype`, trigger nothing. The cause is still unattributed; the
board was lost anyway, because both lookups came back empty while **19 buckets held the
same 337 markers**.

So an empty result is no longer taken at face value: `loadLatestForCity` reads every
`save:`/`session:`/`recent:` bucket and adopts the newest one belonging to the current
city. Two
fields make that decidable — `city` and `savedAt`, written into every payload. They are
optional, and the schema version deliberately **stays at 1**: bumping it would discard
every board already on disk. A bucket without a `city` (written before this existed) is
a last resort, used only when nothing claims the city, since the alternative is drawing
an empty map over a saved board.

The recovery honours the same line as the cache: a brand-new game doesn't read it.

Quota is **not** a constraint here — probing the renderer accepted 10M characters beyond
the 1.65M already stored, so accumulated orphan buckets are cheap redundancy, not a
looming failure.

---

## 7. Naming a station from a marker (the one write to game state)

The opt-in "name stations from markers" setting renames a station the player builds
inside a marker's influence area. Discovered live over CDP against the running RMSP
game on 1.4.x and re-verified on 1.8.0 (a station placed over a marker renamed
"Marcador Teste" came out named "Marcador Teste").

**Station shape** (`store.getState().stations[i]`): `{ id, name, coords, buildType,
stNodeIds, trackIds, … }`. `coords` is **`[lng, lat]`** — the same order a marker
position uses. `buildType` is `"blueprint"` while planned and `"constructed"` once
built.

**Renaming after the fact is a player rename.** 1.8's `updateStationName(id, change)`
takes `{ type: "newName", newName }` (anything else re-derives the name from the
streets), and `api.actions.renameStation(id, name)` calls it. It bails without the
licence check, writes the stations straight to the store (not through `setStations`),
and counts as a rename: achievements, and a $1M benefactor if the name contains
"rockefeller". Committing the stations array with the `name` changed through
**`setStations(next)`** sets the name in the same commit that adds the station, before
any hook could rename it.

**Station groups follow.** `setStations` rebuilds `stationGroups`
(`getStationGroups`): a group of one takes its station's name, a larger group the most
common (or most served) member name, unless the player gave it a `customName`. So a
name set through `setStations` reaches the map label without touching groups.

**When a station enters state.** Placing a blueprint fires, in order:

1. `onBlueprintPlaced(blueprints)` — passes **track** blueprints (`id` like
   `…@@1`, `coords` as segment pairs, `buildType:"blueprint"`); the station is **not in
   `stations` yet**. Useless for renaming the station.
2. `setStations(next)` — the new station enters `stations` with its real id,
   `buildType:"blueprint"` and an auto name. **This is the moment to rename.**
3. `onStationBuilt` — later, on construction (`buildType` → `"constructed"`).

So `StationNamer` **wraps `setStations`** (not a hook): on each call it renames a
station whose `buildType` is a fresh `"blueprint"` (new to the previous array) or which
just left `"blueprint"` (blueprint→constructed, in case the game re-derives the name at
construction). A **loaded** station is `"constructed"` and new to the array but not a
blueprint, so it is left alone — that `buildType` gate is what keeps a city load from
renaming every covered station. The wrap is idempotent (a `WeakSet` of already-wrapped
functions) and re-applied on `onCityLoad`/`onGameLoaded` in case the store hands back a
fresh action.

---

## 8. How the game names a station (the marker's default name)

A new marker gets the name the game would give a station there
(`domain/naming/RoadStationName`), reproducing `getStationName` (main bundle) over
`state.roadsIndex` (an RBush of `{ type, feature }`; only `type: "road"` LineStrings
with a name count):

- **Search radii** `[0.001, 0.002, 0.005, 0.01]` degrees, widening only while nothing
  usable turns up.
- **`formatRoadName`**: ordinals lose their suffix; each word is replaced
  case-insensitively from `ROAD_NAME_REPLACEMENTS` (`Street`/`Saint` → `St`, `Avenue` →
  `Av`, …, compass words and `Extension`/`Tunnel` dropped — `St` itself is kept); a
  leading direction survives only in a two-word name and only as written (`West`, not
  `west`). Banned results: `St, Rd, Av, Dr, Blvd, Pkwy, Pl, Hwy, Sq, Ln`.
- **Scheme** — the player's **Station names** setting (`stationNamingScheme`, read with
  `window.electron.getSetting`, an async `{ success, value }`; unset means
  `"cross-street"`):
  - `"cross-street"`: score = `(angle ≥ 45° ? 1000 : 0) + angle × 10 − metres`, angle
    between the platform's bearing and the road's first-to-last bearing.
  - `"intersection"` (`getIntersectionName`): the 40 nearest usable roads, every pair with
    different formatted names, every crossing turf's `lineIntersect` reports, the crossing
    nearest the station by great-circle distance wins as `"A/B"`; no crossing falls back
    to the cross street.
- Within 50 m of the developer's office the name gets `" - Subway Builder"` appended.
- Nothing found: the game says `"Station"`; the mod returns no name and numbers the
  marker instead.

**turf's `lineIntersect` is a sweep line, and its quirks name stations.** It pushes
every segment end into a binary heap ordered by x then y, with ties broken by heap
order, and pops the active segment with the earliest right end on each right event.
Where one road ends exactly on a vertex where another begins, whether that point counts
depends on which of the two events the heap releases first. A plain segment test reports
it every time and named one São Paulo station differently from the game (`Rua Plínio
Figueiredo/…` instead of `Rua Carlos Comenale/…`), so `domain/naming/SweepLineCrossings`
ports the sweep line and its heap step by step. With it, 12 of 12 markers matched the
game's own station names under the intersection scheme (live, RMSP, 2026-11-28).

---

## What changed since 1.4 (invalidates older notes)

| Area                | Before (1.4.x notes)                                                     | 1.8.0                                                                                               |
| ------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Panel registration  | wiped on city load; re-register unregister-first on every lifecycle hook | upsert, remounts (closes an open panel); wiped on `onGameEnd` only                                  |
| Floating panel      | render gets `{ width, height }`                                          | `height − 50`, inside an `overflow-hidden` box                                                      |
| Toolbar icon        | curated set                                                              | full lucide set                                                                                     |
| `api.storage`       | unusable outside mod context; returns the raw envelope                   | `scoped()` captures the id; values unwrapped; writes queued per mod                                 |
| Game identity       | no stable id; `gameSessionId` changed every session                      | `getGameSessionId()` kept across autosaves and "save as"                                            |
| Hooks               | no unsubscribe                                                           | every hook returns an unsubscribe; `onGameEnd` clears all mod UI                                    |
| `updateStationName` | ignored a custom string                                                  | `{ type: "newName", newName }` sets it (licence-gated, counts as a rename); `actions.renameStation` |
| Station names       | cross street only                                                        | `stationNamingScheme`: cross street or nearest intersection                                         |
| Station groups      | —                                                                        | `stationGroups` named after their stations unless custom-named; rebuilt by `setStations`            |
