# Changelog

## [1.5.0](https://github.com/roquerodrigo/subway-builder-map-markers/compare/v1.4.0...v1.5.0) (2026-12-01)

Markers can now be hidden from the map with a single eye button or a Settings switch.

### New features

- An eye button next to "Add marker", mirrored by a "Show markers" switch in Settings, hides every marker, influence circle and line path on the map, even with the panel open. ([#50](https://github.com/roquerodrigo/subway-builder-map-markers/pull/50))
- The hidden state is remembered, and placing a marker or flying to one from the panel shows the markers again. ([#50](https://github.com/roquerodrigo/subway-builder-map-markers/pull/50))

## [1.4.0](https://github.com/roquerodrigo/subway-builder-map-markers/compare/v1.3.0...v1.4.0) (2026-11-29)

Markers can now be exported and imported as JSON files, new markers follow the game's Station names setting, and markers stay with their own game across autosaves.

### New features

- Settings now has a Backup section: Export markers saves the game's markers and folders to a JSON file, and Import markers replaces them with an exported file after asking for confirmation. ([#48](https://github.com/roquerodrigo/subway-builder-map-markers/pull/48))
- An example board of 328 current and planned São Paulo rail stations, with one folder per line, is included and can be imported into a São Paulo game. ([#48](https://github.com/roquerodrigo/subway-builder-map-markers/pull/48))
- New markers follow the game's Station names setting: with Nearest intersection, a marker is named after the two nearest streets, as the game names a station built there. ([#46](https://github.com/roquerodrigo/subway-builder-map-markers/pull/46))

### Improvements

- Street name abbreviations in new marker names follow the game's current rules, so Saint becomes St and an existing St is kept. ([#46](https://github.com/roquerodrigo/subway-builder-map-markers/pull/46))

### Bug fixes

- Reopening a game's newest autosave showed the markers of the last game played in the same city; markers now stay with their own game across autosaves. ([#46](https://github.com/roquerodrigo/subway-builder-map-markers/pull/46))
- The Map Markers panel no longer closes by itself when the city or map finishes loading while it is open. ([#46](https://github.com/roquerodrigo/subway-builder-map-markers/pull/46))

## [1.3.0](https://github.com/roquerodrigo/subway-builder-map-markers/compare/v1.2.1...v1.3.0) (2026-11-03)

This release lets folders serve as lines: markers join them from the map, lines are drawn through their stations, and new markers are named after nearby streets.

### New features

- A new folder opens straight away, so it can be named, coloured and filled without an extra click. ([#24](https://github.com/roquerodrigo/subway-builder-map-markers/pull/24))
- A new marker is named after the streets around it, the way the game names a station built there. ([#22](https://github.com/roquerodrigo/subway-builder-map-markers/pull/22))
- A marker dropped on a folder's line joins that folder, and a line can be dragged onto a marker to add it. ([#21](https://github.com/roquerodrigo/subway-builder-map-markers/pull/21))
- The markers of each folder are joined by a dashed guide line in panel order, and a folder can be sorted along its shortest path. ([#19](https://github.com/roquerodrigo/subway-builder-map-markers/pull/19))
- A marker can belong to several folders at once, so a station where lines meet sits on each of them. ([#19](https://github.com/roquerodrigo/subway-builder-map-markers/pull/19))

### Improvements

- A marker takes the colour of the folder it joins and turns black when it sits on two or more lines. Folder chips on a card open that folder. ([#23](https://github.com/roquerodrigo/subway-builder-map-markers/pull/23))
- Folders open into a view of their own with a back button, so a long line no longer buries the other folders. ([#22](https://github.com/roquerodrigo/subway-builder-map-markers/pull/22))
- A marker added to a folder lands between the stops it belongs between, instead of at the end of the line. ([#21](https://github.com/roquerodrigo/subway-builder-map-markers/pull/21))
- Folder lines draw a straight platform at every station, joined by smooth curves, and stay readable on dark and light maps. ([#20](https://github.com/roquerodrigo/subway-builder-map-markers/pull/20))
- Clicking a marker on the map opens its card in the panel. Markers step aside when the map is zoomed far out. ([#20](https://github.com/roquerodrigo/subway-builder-map-markers/pull/20))

## [1.2.1](https://github.com/roquerodrigo/subway-builder-map-markers/compare/v1.2.0...v1.2.1) (2026-07-28)


### Miscellaneous Chores

* allow installing on any game version from 1.4.0 up ([9dee796](https://github.com/roquerodrigo/subway-builder-map-markers/commit/9dee796507069ce0743a3a015cf7d2f67413916a))

## [1.2.0](https://github.com/roquerodrigo/subway-builder-map-markers/compare/v1.1.1...v1.2.0) (2026-07-27)


### Features

* centre the map from anywhere on a marker card ([4d1ef27](https://github.com/roquerodrigo/subway-builder-map-markers/commit/4d1ef27f69c7eae4d7f150517b2ac1c012a46ec0))
* keep the board in the game's per-mod file instead of localStorage ([8ed8c13](https://github.com/roquerodrigo/subway-builder-map-markers/commit/8ed8c13c335d4e60d0a329750b7b04d700940939))
* let the overlay fade all the way out while the panel is closed ([56a7f5d](https://github.com/roquerodrigo/subway-builder-map-markers/commit/56a7f5df3a272f2aff1bfd174e5357c71713bd77))
* reorder markers and folders by dragging them ([ffb8247](https://github.com/roquerodrigo/subway-builder-map-markers/commit/ffb8247c6864a8281c2bcb5e161b455abe189d7b))


### Bug Fixes

* recover a stranded board instead of drawing an empty map ([9b89243](https://github.com/roquerodrigo/subway-builder-map-markers/commit/9b8924321965b24e8ed9f2769e9075a927a5b525))

## [1.1.1](https://github.com/roquerodrigo/subway-builder-map-markers/compare/v1.1.0...v1.1.1) (2026-07-25)


### Bug Fixes

* never delete a city's marker cache ([faea23e](https://github.com/roquerodrigo/subway-builder-map-markers/commit/faea23e30372c86ed610a35d1a101ae941ec1c17))

## [1.1.0](https://github.com/roquerodrigo/subway-builder-map-markers/compare/v1.0.1...v1.1.0) (2026-07-18)


### Features

* group markers into folders that hide as a unit ([a6e35c4](https://github.com/roquerodrigo/subway-builder-map-markers/commit/a6e35c4e1b0bd981196b67c5eda3789e6b582a29))
* name a station from the marker where it is placed ([3db1987](https://github.com/roquerodrigo/subway-builder-map-markers/commit/3db19879e0f842134b3cb02854ed21d77847f0b6))
* persist each folder's open/closed state ([c4ae8bd](https://github.com/roquerodrigo/subway-builder-map-markers/commit/c4ae8bd5c1f056cfc05f8b8b75ca1bbc076569a5))


### Miscellaneous Chores

* widen the subway-builder range to any 1.4.x ([80f14c6](https://github.com/roquerodrigo/subway-builder-map-markers/commit/80f14c66a3dd92897520c6fffe21157f352e3dac))

## [1.0.1](https://github.com/roquerodrigo/subway-builder-map-markers/compare/v1.0.0...v1.0.1) (2026-07-18)


### Miscellaneous Chores

* support Subway Builder 1.4.12 ([#2](https://github.com/roquerodrigo/subway-builder-map-markers/issues/2)) ([5a5e608](https://github.com/roquerodrigo/subway-builder-map-markers/commit/5a5e608faf1cb7047454f32e333593230b858e68))

## 1.0.0 (2026-07-15)


### Features

* add draggable map markers for sketching stations ([58af9bc](https://github.com/roquerodrigo/subway-builder-map-markers/commit/58af9bc43a9f107f304f13489ad6850d50177bb5))


### Bug Fixes

* don't place a marker the player already cancelled ([56cc5b4](https://github.com/roquerodrigo/subway-builder-map-markers/commit/56cc5b4b7d60f8fefc346229f2cdd9f4d93a806c))
* harden settings, hook registration and marker creation ([75b836c](https://github.com/roquerodrigo/subway-builder-map-markers/commit/75b836cadaad0d3c67722903acddc70bb6120d0f))
* keep the magnetic snap from flinging markers across the map ([7877d0f](https://github.com/roquerodrigo/subway-builder-map-markers/commit/7877d0f61f0e12b9d32a0b073fcb685a761dcd27))
* stop losing markers when the game syncs ([3f00235](https://github.com/roquerodrigo/subway-builder-map-markers/commit/3f00235a20ca627bd7a8ee2aa5381f153e5531ae))
