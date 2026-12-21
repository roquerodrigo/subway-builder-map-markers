import type { RoadSegment } from '@/domain/naming/RoadStationName';
import type { Coordinate } from '@/shared/game/Coordinate';
import type { IndexedRoad, RoadIndex, StoreCallbacks } from '@/shared/game/StoreCallbacks';

import { stationNameFromRoads } from '@/domain/naming/RoadStationName';
import { StationNamingSchemeSetting } from '@/infrastructure/game/StationNamingSchemeSetting';

// Names a new marker the way the game names a station it builds there: off the roads
// around it, out of the game's own `roadsIndex`, under the player's naming scheme.
// Everything is optional — a game with no road index (or a state we can't read) simply
// yields no name, and the caller falls back to its own numbering.
export class RoadNamer {
  constructor(
    private readonly storeCallbacks: null | StoreCallbacks,
    private readonly scheme: StationNamingSchemeSetting = new StationNamingSchemeSetting(),
  ) {}

  // `alongBearing` is the direction the line runs at that point, which is what makes
  // the cross street win; null where the marker is on no line.
  nameFor(position: Coordinate, alongBearing: null | number = null): null | string {
    const index = this.index();
    if (!index) {
      return null;
    }

    return stationNameFromRoads(
      position,
      alongBearing,
      (radius) => this.roadsWithin(index, position, radius),
      this.scheme.current(),
    );
  }

  // The scheme is read asynchronously, so it is refreshed ahead of the click that names.
  prepare(): void {
    void this.scheme.refresh();
  }

  private index(): null | RoadIndex {
    try {
      const index = this.storeCallbacks?.getState().roadsIndex;

      return typeof index?.search === 'function' ? index : null;
    } catch {
      return null;
    }
  }

  private roadsWithin(index: RoadIndex, [lng, lat]: Coordinate, radius: number): RoadSegment[] {
    let found: IndexedRoad[];
    try {
      found = index.search({
        maxX: lng + radius,
        maxY: lat + radius,
        minX: lng - radius,
        minY: lat - radius,
      });
    } catch {
      return [];
    }

    return found
      .filter((road) => road.type === 'road' && road.feature?.geometry?.type === 'LineString')
      .map((road) => ({
        coordinates: road.feature?.geometry?.coordinates ?? [],
        name:
          typeof road.feature?.properties?.name === 'string' ? road.feature.properties.name : '',
      }))
      .filter((road) => road.name !== '');
  }
}
