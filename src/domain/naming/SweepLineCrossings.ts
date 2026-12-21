import type { Coordinate } from '@/shared/game/Coordinate';

// Where two roads cross, found exactly the way the game finds it: turf's `lineIntersect`,
// a sweep line over a binary heap. It is reproduced step by step, heap included, because
// its quirks decide station names: where one road ends on a vertex of another, the
// crossing is reported or missed depending on the order the heap releases the two events
// sharing that point, and a plain segment test would report it every time.

type Comparator<T> = (one: T, other: T) => number;

interface Segment {
  left: SweepEvent;
  right: SweepEvent;
}

interface SweepEvent {
  isLeftEndpoint: boolean;
  other: SweepEvent;
  point: { x: number; y: number };
  roadIndex: number;
}

class BinaryHeap<T> {
  readonly items: T[] = [];

  get size(): number {
    return this.items.length;
  }

  constructor(private readonly compare: Comparator<T>) {}

  pop(): T | undefined {
    if (this.items.length === 0) {
      return undefined;
    }
    const top = this.items[0];
    const bottom = this.items.pop() as T;
    if (this.items.length > 0) {
      this.items[0] = bottom;
      this.down(0);
    }

    return top;
  }

  push(item: T): void {
    this.items.push(item);
    this.up(this.items.length - 1);
  }

  private down(start: number): void {
    const { compare, items } = this;
    const half = items.length >> 1;
    const item = items[start];
    let position = start;
    while (position < half) {
      let child = (position << 1) + 1;
      let best = items[child];
      const right = child + 1;
      if (right < items.length && compare(items[right], best) < 0) {
        child = right;
        best = items[right];
      }
      if (compare(best, item) >= 0) {
        break;
      }
      items[position] = best;
      position = child;
    }
    items[position] = item;
  }

  private up(start: number): void {
    const { compare, items } = this;
    const item = items[start];
    let position = start;
    while (position > 0) {
      const parent = (position - 1) >> 1;
      const current = items[parent];
      if (compare(item, current) >= 0) {
        break;
      }
      items[position] = current;
      position = parent;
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
  while (events.size > 0) {
    const event = events.pop() as SweepEvent;
    if (event.isLeftEndpoint) {
      const segment: Segment = {
        left: event,
        right: event.other,
      };
      for (const activeSegment of active.items) {
        if (activeSegment.left.roadIndex === event.roadIndex) {
          continue;
        }
        const crossing = segmentCrossing(segment, activeSegment);
        if (crossing !== null) {
          crossings.push(crossing);
        }
      }
      active.push(segment);
    } else {
      active.pop();
    }
  }

  return withoutDuplicates(crossings);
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

function leftmostEventFirst(one: SweepEvent, other: SweepEvent): number {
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
  for (let index = 0; index < road.length - 1; index++) {
    const start = {
      point: {
        x: road[index][0],
        y: road[index][1],
      },
      roadIndex,
    } as SweepEvent;
    const end = {
      point: {
        x: road[index + 1][0],
        y: road[index + 1][1],
      },
      roadIndex,
    } as SweepEvent;
    start.other = end;
    end.other = start;
    start.isLeftEndpoint = leftmostEventFirst(start, end) <= 0;
    end.isLeftEndpoint = !start.isLeftEndpoint;
    events.push(start);
    events.push(end);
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
