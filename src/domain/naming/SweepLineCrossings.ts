import type { Coordinate } from '@/shared/game/Coordinate';

import { consecutivePairs } from '@/domain/geo/ConsecutivePairs';

// Where two roads cross, found exactly the way the game finds it: turf's `lineIntersect`,
// a sweep line over a binary heap. It is reproduced step by step, heap included, because
// its quirks decide station names: where one road ends on a vertex of another, the
// crossing is reported or missed depending on the order the heap releases the two events
// sharing that point, and a plain segment test would report it every time.

type Comparator<T> = (one: T, other: T) => number;

interface Endpoint {
  point: { x: number; y: number };
  roadIndex: number;
}

interface Segment {
  left: Endpoint;
  right: Endpoint;
}

interface SweepEvent extends Endpoint {
  isLeftEndpoint: boolean;
  other: Endpoint;
}

class BinaryHeap<T extends object> {
  readonly items: T[] = [];

  constructor(private readonly compare: Comparator<T>) {}

  pop(): T | undefined {
    const top = this.items[0];
    const bottom = this.items.pop();
    if (bottom && this.items.length > 0) {
      this.placeFromTop(bottom);
    }

    return top;
  }

  push(item: T): void {
    this.items.push(item);
    this.raiseLast(item);
  }

  private placeFromTop(item: T): void {
    const { compare, items } = this;
    let position = 0;
    let child = 1;
    let best = items[child];
    while (best) {
      const right = items[child + 1];
      if (right && compare(right, best) < 0) {
        child += 1;
        best = right;
      }
      if (compare(best, item) >= 0) {
        break;
      }
      items[position] = best;
      position = child;
      child = (position << 1) + 1;
      best = items[child];
    }
    items[position] = item;
  }

  private raiseLast(item: T): void {
    const { compare, items } = this;
    let position = items.length - 1;
    let parent = (position - 1) >> 1;
    let current = items[parent];
    while (current && compare(item, current) < 0) {
      items[position] = current;
      position = parent;
      parent = (position - 1) >> 1;
      current = items[parent];
    }
    items[position] = item;
  }
}

export function crossingsOf(one: Coordinate[], other: Coordinate[]): Coordinate[] {
  const events = new BinaryHeap<SweepEvent>(leftmostEventFirst);
  queueSegments(one, 0, events);
  queueSegments(other, 1, events);
  const crossings: Coordinate[] = [];
  const active = new BinaryHeap<Segment>(earliestRightEndpointFirst);
  for (let event = events.pop(); event; event = events.pop()) {
    if (event.isLeftEndpoint) {
      const segment: Segment = {
        left: event,
        right: event.other,
      };
      crossings.push(...crossingsWith(segment, active.items));
      active.push(segment);
    } else {
      active.pop();
    }
  }

  return withoutDuplicates(crossings);
}

function crossingsWith(segment: Segment, activeSegments: Segment[]): Coordinate[] {
  return activeSegments
    .filter((activeSegment) => activeSegment.left.roadIndex !== segment.left.roadIndex)
    .map((activeSegment) => segmentCrossing(segment, activeSegment))
    .filter((crossing) => crossing !== null);
}

function earliestRightEndpointFirst(one: Segment, other: Segment): number {
  if (one.right.point.x !== other.right.point.x) {
    return one.right.point.x > other.right.point.x ? 1 : -1;
  }
  if (one.right.point.y !== other.right.point.y) {
    return one.right.point.y < other.right.point.y ? 1 : -1;
  }

  return 1;
}

function endpointAt([x, y]: Coordinate, roadIndex: number): Endpoint {
  return {
    point: {
      x,
      y,
    },
    roadIndex,
  };
}

function leftmostEventFirst(one: Endpoint, other: Endpoint): number {
  if (one.point.x !== other.point.x) {
    return one.point.x > other.point.x ? 1 : -1;
  }
  if (one.point.y !== other.point.y) {
    return one.point.y > other.point.y ? 1 : -1;
  }

  return 1;
}

function queueSegments(
  road: Coordinate[],
  roadIndex: number,
  events: BinaryHeap<SweepEvent>,
): void {
  for (const [from, to] of consecutivePairs(road)) {
    const start = endpointAt(from, roadIndex);
    const end = endpointAt(to, roadIndex);
    const startsLeft = leftmostEventFirst(start, end) <= 0;
    events.push({
      ...start,
      isLeftEndpoint: startsLeft,
      other: end,
    });
    events.push({
      ...end,
      isLeftEndpoint: !startsLeft,
      other: start,
    });
  }
}

function segmentCrossing(one: Segment, other: Segment): Coordinate | null {
  const { x: startX, y: startY } = one.left.point;
  const { x: endX, y: endY } = one.right.point;
  const { x: otherStartX, y: otherStartY } = other.left.point;
  const { x: otherEndX, y: otherEndY } = other.right.point;
  const denominator =
    (otherEndY - otherStartY) * (endX - startX) - (otherEndX - otherStartX) * (endY - startY);
  if (denominator === 0) {
    return null;
  }
  const along =
    ((otherEndX - otherStartX) * (startY - otherStartY) -
      (otherEndY - otherStartY) * (startX - otherStartX)) /
    denominator;
  const otherAlong =
    ((endX - startX) * (startY - otherStartY) - (endY - startY) * (startX - otherStartX)) /
    denominator;
  if (along < 0 || along > 1 || otherAlong < 0 || otherAlong > 1) {
    return null;
  }

  return [startX + along * (endX - startX), startY + along * (endY - startY)];
}

function withoutDuplicates(crossings: Coordinate[]): Coordinate[] {
  const seen = new Set<string>();

  return crossings.filter((crossing) => {
    const key = crossing.join(',');
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);

    return true;
  });
}
