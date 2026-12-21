import { describe, expect, it } from 'vitest';

import { isRecord } from '@/shared/isRecord';

describe('isRecord', () => {
  it('accepts an object', () => {
    expect(isRecord({ id: 'a' })).toBe(true);
  });

  it.each([null, undefined, 'text', 1, true])('rejects %s', (value) => {
    expect(isRecord(value)).toBe(false);
  });
});
