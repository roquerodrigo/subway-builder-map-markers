import { describe, expect, it } from 'vitest';

import type { Coordinate } from '@/shared/game/Coordinate';

import { crossingsOf } from '@/domain/naming/SweepLineCrossings';

describe('crossingsOf', () => {
  it('finds where two roads cross', () => {
    expect(
      crossingsOf(
        [
          [0, 0],
          [2, 2],
        ],
        [
          [0, 2],
          [2, 0],
        ],
      ),
    ).toEqual([[1, 1]]);
  });

  it('finds every crossing along roads with several segments', () => {
    const zigzag: Coordinate[] = [
      [0, 0],
      [1, 2],
      [2, 0],
      [3, 2],
    ];
    const straight: Coordinate[] = [
      [0, 1],
      [3, 1],
    ];
    expect(crossingsOf(zigzag, straight)).toHaveLength(3);
  });

  it('finds nothing between parallel roads', () => {
    expect(
      crossingsOf(
        [
          [0, 0],
          [2, 0],
        ],
        [
          [0, 1],
          [2, 1],
        ],
      ),
    ).toEqual([]);
  });

  it('finds nothing between roads that would only cross further along', () => {
    expect(
      crossingsOf(
        [
          [0, 0],
          [1, 0],
        ],
        [
          [2, -1],
          [2, 1],
        ],
      ),
    ).toEqual([]);
  });

  it('reports a crossing at a shared vertex once', () => {
    const one: Coordinate[] = [
      [0, 0],
      [1, 1],
      [2, 0],
    ];
    const other: Coordinate[] = [
      [0, 2],
      [1, 1],
      [2, 2],
    ];
    expect(crossingsOf(one, other)).toEqual([[1, 1]]);
  });

  it('reports two roads that start from the same point', () => {
    expect(
      crossingsOf(
        [
          [0, 0],
          [2, 1],
        ],
        [
          [0, 0],
          [2, -1],
        ],
      ),
    ).toEqual([[0, 0]]);
  });

  it('never reports a road crossing itself', () => {
    const loop: Coordinate[] = [
      [0, 0],
      [2, 2],
      [2, 0],
      [0, 2],
    ];
    expect(
      crossingsOf(loop, [
        [5, 5],
        [6, 6],
      ]),
    ).toEqual([]);
  });

  it('takes a road drawn right to left as well', () => {
    expect(
      crossingsOf(
        [
          [2, 2],
          [0, 0],
        ],
        [
          [2, 0],
          [0, 2],
        ],
      ),
    ).toEqual([[1, 1]]);
  });
});
