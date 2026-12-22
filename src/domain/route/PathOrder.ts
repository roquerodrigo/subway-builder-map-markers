import type { Coordinate } from '@/shared/game/Coordinate';

import { localPlaneFor, planarDistance } from '@/domain/geo/LocalPlane';

// Trying every start is what makes the greedy walk reliable, and it costs one walk per
// marker; past this many markers a folder samples starts evenly instead, so a huge
// folder can't stall the click that asked for it.
const MAX_STARTS = 64;
// 2-opt normally settles in a handful of passes. The cap is a backstop against a
// pathological board, not a tuning knob.
const MAX_IMPROVEMENT_PASSES = 24;

type DistanceBetween = (from: number, to: number) => number;

interface Positioned {
  position: Coordinate;
}

// Where a new stop belongs on a line that is already in order: the place that
// lengthens it least. A station added to a line is a stop between two others, not an
// extension past its terminus, and appending it there would double the line back on
// itself — so this is what "add to folder" uses instead of the end of the list.
//
// Cheapest insertion, one pass: every gap costs the detour through the new point minus
// the leg it replaces, and the two ends cost the leg out to it.
export function insertionIndexFor(line: Coordinate[], point: Coordinate): number {
  if (line.length < 2) {
    return line.length;
  }
  const plane = localPlaneFor([...line, point]);
  const stops = line.map(plane.project);
  const stop = plane.project(point);

  let best = 0;
  let bestCost = Infinity;
  for (let index = 0; index <= stops.length; index++) {
    const cost = insertionCost(stops[index - 1], stop, stops[index]);
    if (cost < bestCost) {
      best = index;
      bestCost = cost;
    }
  }

  return best;
}

// Put markers in the order a line would visit them: the shortest open path through all
// of them. That's what turns a folder into a route — a board imported (or typed) in
// alphabetical order draws a line that criss-crosses the city, because the drawn line
// follows the order the panel lists.
//
// Shortest-path-through-every-point is the travelling salesman, so this is the usual
// pair of heuristics rather than an exact answer: a greedy nearest-neighbor walk from
// each candidate start (the best of those walks wins), then 2-opt, which repeatedly
// reverses the stretch between two markers whenever that shortens the path — exactly
// the move that undoes the crossings the greedy walk leaves behind. On markers strung
// along a real line this lands on the obvious answer; on a board that isn't a line it
// still gives an order the player can drag into place from.
//
// The result is a new array; the input is left alone.
export function orderAlongPath<Item extends Positioned>(items: Item[]): Item[] {
  if (items.length < 3) {
    return [...items];
  }

  const plane = localPlaneFor(items.map((item) => item.position));
  const points = items.map((item) => plane.project(item.position));
  const distance = distancesBetween(points);

  let best: null | number[] = null;
  let bestLength = Number.POSITIVE_INFINITY;
  for (const start of candidateStarts(items.length)) {
    const walk = improve(nearestNeighborWalk(start, items.length, distance), distance);
    const length = pathLength(walk, distance);
    if (length < bestLength) {
      best = walk;
      bestLength = length;
    }
  }

  return facingTheOriginalWay(best ?? items.map((_, index) => index)).flatMap((index) =>
    items.slice(index, index + 1),
  );
}

// Every start while a folder is small enough, and an even sample of them beyond that.
function candidateStarts(count: number): number[] {
  if (count <= MAX_STARTS) {
    return Array.from({ length: count }, (_, index) => index);
  }
  const stride = count / MAX_STARTS;

  return Array.from({ length: MAX_STARTS }, (_, index) => Math.floor(index * stride));
}

function distancesBetween(points: Coordinate[]): DistanceBetween {
  // One flat table: 2-opt reads it millions of times, and nested rows double the time of a sort.
  const table = Float64Array.from(
    points.flatMap((from) => points.map((to) => planarDistance(from, to))),
  );

  return (from, to) => {
    const distance = table[from * points.length + to];
    if (distance === undefined) {
      throw new RangeError(`no distance between the points ${from} and ${to}`);
    }

    return distance;
  };
}

// A path is as short run either way, so which end comes first is a free choice: take
// the one that starts nearer the top of the list the player already has. Sorting a
// folder twice, or sorting one that was nearly right, then can't flip the line around
// for no visible reason.
function facingTheOriginalWay(walk: number[]): number[] {
  const first = walk[0];
  const last = walk.at(-1);

  return first !== undefined && last !== undefined && first > last ? walk.toReversed() : walk;
}

// 2-opt for an open path: reverse the stretch between two positions whenever that
// shortens the whole path. Unlike the closed-tour version, reversing a stretch that
// runs to the end re-links only its start — there is no edge back to the beginning.
function improve(walk: number[], distance: DistanceBetween): number[] {
  const order = [...walk];
  for (let pass = 0; pass < MAX_IMPROVEMENT_PASSES; pass++) {
    if (!improveOnce(order, distance)) {
      return order;
    }
  }

  return order;
}

// One pass over every stretch, reversing in place; whether anything got shorter.
function improveOnce(order: number[], distance: DistanceBetween): boolean {
  let improved = false;
  for (let from = 1; from < order.length; from++) {
    for (let to = from + 1; to < order.length; to++) {
      const beforeStretch = order[from - 1];
      const afterStretch = order[to + 1];
      const before =
        legLength(beforeStretch, order[from], distance) +
        legLength(order[to], afterStretch, distance);
      const after =
        legLength(beforeStretch, order[to], distance) +
        legLength(order[from], afterStretch, distance);
      if (after < before) {
        reverse(order, from, to);
        improved = true;
      }
    }
  }

  return improved;
}

// What a stop costs between its two neighbors: the detour through it, or the leg out
// to it past either end of the line.
function insertionCost(
  before: Coordinate | undefined,
  stop: Coordinate,
  after: Coordinate | undefined,
): number {
  if (before && after) {
    return (
      planarDistance(before, stop) + planarDistance(stop, after) - planarDistance(before, after)
    );
  }
  const neighbor = before ?? after;

  return neighbor ? planarDistance(stop, neighbor) : 0;
}

// Nothing past the last stop: there is no leg to measure.
function legLength(
  from: number | undefined,
  to: number | undefined,
  distance: DistanceBetween,
): number {
  return from === undefined || to === undefined ? 0 : distance(from, to);
}

function nearestNeighborWalk(start: number, count: number, distance: DistanceBetween): number[] {
  const visited = new Set<number>([start]);
  const walk = [start];
  let current = start;
  while (walk.length < count) {
    let next = -1;
    let shortest = Number.POSITIVE_INFINITY;
    for (let candidate = 0; candidate < count; candidate++) {
      if (!visited.has(candidate) && distance(current, candidate) < shortest) {
        next = candidate;
        shortest = distance(current, candidate);
      }
    }
    visited.add(next);
    walk.push(next);
    current = next;
  }

  return walk;
}

function pathLength(walk: number[], distance: DistanceBetween): number {
  return walk.reduce((total, stop, step) => total + legLength(walk[step - 1], stop, distance), 0);
}

function reverse(order: number[], from: number, to: number): void {
  order.splice(from, to - from + 1, ...order.slice(from, to + 1).toReversed());
}
