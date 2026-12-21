import { describe, expect, it } from 'vitest';

import { consecutivePairs } from '@/domain/geo/ConsecutivePairs';

const FIRST = { name: 'first' };
const SECOND = { name: 'second' };
const THIRD = { name: 'third' };

describe('consecutivePairs', () => {
  it('pairs every item with the one after it', () => {
    expect(consecutivePairs([FIRST, SECOND, THIRD])).toEqual([
      [FIRST, SECOND],
      [SECOND, THIRD],
    ]);
  });

  it('has no pair to give for fewer than two items', () => {
    expect(consecutivePairs([])).toEqual([]);
    expect(consecutivePairs([FIRST])).toEqual([]);
  });
});
