import type { Coordinate } from '@/shared/game/Coordinate';

import { consecutivePairs } from '@/domain/geo/ConsecutivePairs';
import { crossingsOf } from '@/domain/naming/SweepLineCrossings';

// How the game names a station it builds, reproduced so a marker dropped on the map
// arrives with the same name the station there would get. The rules are the game's own
// (renderer bundle, `getStationName`/`formatRoadName`): the radii it widens the search
// through, the cross-street preference, the suffix abbreviations and the suffixes that
// can't stand alone as a name.
export const ROAD_SEARCH_RADII = [0.001, 0.002, 0.005, 0.01];
// A road crossing the line at 45° or more is a cross street, and a station is named
// after the street it crosses far more often than the one it runs along.
const CROSS_STREET_ANGLE = 45;
const CROSS_STREET_BONUS = 1000;
const DEGREES_PER_ANGLE = 10;
const EARTH_RADIUS_METERS = 6371008.8;
const METERS_PER_DEGREE_LATITUDE = 111320;
const RADIANS = Math.PI / 180;

const ABBREVIATIONS: Record<string, string> = {
  avenue: 'Av',
  boulevard: 'Blvd',
  drive: 'Dr',
  e: '',
  east: '',
  extension: '',
  heights: 'Hts',
  highway: 'Hwy',
  lane: 'Ln',
  n: '',
  ne: '',
  north: '',
  northeast: '',
  northwest: '',
  nw: '',
  parkway: 'Pkwy',
  place: 'Pl',
  road: 'Rd',
  s: '',
  saint: 'St',
  se: '',
  south: '',
  southeast: '',
  southwest: '',
  square: 'Sq',
  street: 'St',
  sw: '',
  tunnel: '',
  w: '',
  west: '',
};
// A name that is nothing but a suffix names nothing.
const BANNED = new Set(['Av', 'Blvd', 'Dr', 'Hwy', 'Ln', 'Pkwy', 'Pl', 'Rd', 'Sq', 'St']);
// Kept when it opens a two-word name ("West Side"), dropped anywhere else. Matched as
// written, like the game does: a lowercase "west" is never kept.
const DIRECTIONS = new Set([
  'E',
  'East',
  'N',
  'NE',
  'North',
  'Northeast',
  'Northwest',
  'NW',
  'S',
  'SE',
  'South',
  'Southeast',
  'Southwest',
  'SW',
  'W',
  'West',
]);
const INTERSECTION_ROAD_LIMIT = 40;
const OFFICE_POSITION: Coordinate = [-73.99634494754109, 40.71334326185537];
const OFFICE_RADIUS_METERS = 50;
const OFFICE_SUFFIX = ' - Subway Builder';

// A road the search turned up: its name and the shape it runs in.
export interface RoadSegment {
  coordinates: Coordinate[];
  name: string;
}

// The game's "Station naming" setting: after the street the line crosses, or after the
// nearest intersection ("Main St/1 Av").
export type StationNamingScheme = 'cross-street' | 'intersection';

interface NamedCrossing {
  meters: number;
  name: string;
}

interface NamedRoad extends RoadSegment {
  formattedName: string;
}

// "42nd Street Extension" → "42 St". Ordinals lose their suffix, each word is
// abbreviated (or dropped), and a leading direction survives only in a two-word name.
export function formatRoadName(name: string): string {
  const words = name.replace(/(\d+)(st|nd|rd|th)\b/gi, '$1').split(/\s+/);

  return words
    .map((word, index) => {
      if (index === 0 && words.length === 2 && DIRECTIONS.has(word)) {
        return word;
      }

      return ABBREVIATIONS[word.toLowerCase()] ?? word;
    })
    .filter((word) => word !== '')
    .join(' ')
    .trim()
    .replace(/\s+/g, ' ');
}

// Name a station at `at` after the roads around it. `alongBearing` is the direction the
// line runs there (a folder's platform), which is what makes a cross street win; pass
// null where there is no line yet and the nearest named road wins instead. Under the
// intersection scheme the nearest crossing of two differently named roads wins, and
// the cross-street rule is the fallback where no two roads cross.
//
// `search` is asked for the roads inside each radius in turn, widening only when the
// last one turned up nothing usable — the game's own escalation, and the reason a
// station in an empty stretch still finds a name.
export function stationNameFromRoads(
  at: Coordinate,
  alongBearing: null | number,
  search: (radius: number) => RoadSegment[],
  scheme: StationNamingScheme = 'cross-street',
): null | string {
  const name =
    (scheme === 'intersection' ? intersectionNameFromRoads(at, search) : null) ??
    crossStreetNameFromRoads(at, alongBearing, search);

  return name === null ? null : withOfficeSuffix(name, at);
}

// The smaller angle between two bearings, and between a bearing and its reverse: a
// road running north-south crosses one running east-west whichever way each is drawn.
function angleBetween(one: number, other: number): number {
  const difference = Math.abs(((one - other + 360) % 360) - 180);

  return Math.min(difference, 180 - difference);
}

// The compass bearing of a line, 0–360, as the game measures it: first point to last.
function bearingOf(coordinates: Coordinate[]): number {
  const start = coordinates[0];
  const end = coordinates.at(-1);
  if (!start || !end) {
    return 0;
  }
  const [fromLng, fromLat] = start;
  const [toLng, toLat] = end;
  const from = fromLat * RADIANS;
  const to = toLat * RADIANS;
  const deltaLng = (toLng - fromLng) * RADIANS;
  const y = Math.sin(deltaLng) * Math.cos(to);
  const x = Math.cos(from) * Math.sin(to) - Math.sin(from) * Math.cos(to) * Math.cos(deltaLng);
  const bearing = Math.atan2(y, x) / RADIANS;

  return bearing < 0 ? bearing + 360 : bearing;
}

function crossStreetNameFromRoads(
  at: Coordinate,
  alongBearing: null | number,
  search: (radius: number) => RoadSegment[],
): null | string {
  for (const radius of ROAD_SEARCH_RADII) {
    const [best] = usableRoads(search(radius))
      .map((road) => ({
        name: road.formattedName,
        score: scoreOf(at, alongBearing, road),
      }))
      .toSorted((one, other) => other.score - one.score);
    if (best) {
      return best.name;
    }
  }

  return null;
}

function distanceToSegment(point: Coordinate, from: Coordinate, to: Coordinate): number {
  const alongX = to[0] - from[0];
  const alongY = to[1] - from[1];
  const lengthSquared = alongX * alongX + alongY * alongY;
  if (lengthSquared === 0) {
    return Math.hypot(point[0] - from[0], point[1] - from[1]);
  }
  const at = Math.min(
    1,
    Math.max(0, ((point[0] - from[0]) * alongX + (point[1] - from[1]) * alongY) / lengthSquared),
  );

  return Math.hypot(point[0] - (from[0] + at * alongX), point[1] - (from[1] + at * alongY));
}

// The nearest crossing of two differently named roads among the 40 nearest, scanning
// pairs in order of distance so a tie goes to the nearer roads, as in the game.
function intersectionNameFromRoads(
  at: Coordinate,
  search: (radius: number) => RoadSegment[],
): null | string {
  for (const radius of ROAD_SEARCH_RADII) {
    const nearest = usableRoads(search(radius))
      .map((road) => ({
        ...road,
        meters: metersToSegment(at, road.coordinates),
      }))
      .toSorted((one, other) => one.meters - other.meters)
      .slice(0, INTERSECTION_ROAD_LIMIT);
    const best = nearestCrossing(at, nearest);
    if (best !== null) {
      return best.name;
    }
  }

  return null;
}

// Great-circle distance, as turf's `distance` measures it.
function metersBetween(from: Coordinate, to: Coordinate): number {
  const deltaLat = (to[1] - from[1]) * RADIANS;
  const deltaLng = (to[0] - from[0]) * RADIANS;
  const haversine =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(from[1] * RADIANS) * Math.cos(to[1] * RADIANS) * Math.sin(deltaLng / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(haversine));
}

function metersToSegment(at: Coordinate, coordinates: Coordinate[]): number {
  const scale = Math.cos(at[1] * RADIANS);
  const point: Coordinate = [at[0] * scale, at[1]];
  let closest = Infinity;
  const scaled = coordinates.map(([lng, lat]): Coordinate => [lng * scale, lat]);
  for (const [from, to] of consecutivePairs(scaled)) {
    closest = Math.min(closest, distanceToSegment(point, from, to));
  }

  return closest * METERS_PER_DEGREE_LATITUDE;
}

function namedCrossings(at: Coordinate, one: NamedRoad, other: NamedRoad): NamedCrossing[] {
  if (one.formattedName === other.formattedName) {
    return [];
  }

  return crossingsOf(one.coordinates, other.coordinates).map((crossing) => ({
    meters: metersBetween(at, crossing),
    name: `${one.formattedName}/${other.formattedName}`,
  }));
}

// Of equally near crossings, the first one found.
function nearerCrossing(best: NamedCrossing | null, candidate: NamedCrossing): NamedCrossing {
  return best === null || candidate.meters < best.meters ? candidate : best;
}

function nearestCrossing(at: Coordinate, roads: NamedRoad[]): NamedCrossing | null {
  return roads
    .flatMap((road, index) =>
      roads.slice(index + 1).flatMap((other) => namedCrossings(at, road, other)),
    )
    .reduce<NamedCrossing | null>(nearerCrossing, null);
}

// Nearest wins, but a cross street beats every road the line merely runs along —
// scored the way the game scores it, in metres against degrees.
function scoreOf(at: Coordinate, alongBearing: null | number, road: RoadSegment): number {
  const meters = metersToSegment(at, road.coordinates);
  if (alongBearing === null) {
    return -meters;
  }
  const angle = angleBetween(alongBearing, bearingOf(road.coordinates));

  return (
    (angle >= CROSS_STREET_ANGLE ? CROSS_STREET_BONUS : 0) + angle * DEGREES_PER_ANGLE - meters
  );
}

function usableRoads(roads: RoadSegment[]): NamedRoad[] {
  return roads
    .filter((road) => road.name !== '' && road.coordinates.length >= 2)
    .map((road) => ({
      ...road,
      formattedName: formatRoadName(road.name),
    }))
    .filter((road) => road.formattedName.length > 0 && !BANNED.has(road.formattedName));
}

// The game's easter egg: a station on its own office's doorstep says so.
function withOfficeSuffix(name: string, at: Coordinate): string {
  return metersBetween(at, OFFICE_POSITION) <= OFFICE_RADIUS_METERS ? name + OFFICE_SUFFIX : name;
}
