import { describe, expect, it } from 'vitest';

import type { Board } from '@/domain/backup/BoardBackup';
import type { MarkerGroup } from '@/domain/group/MarkerGroup';
import type { Marker } from '@/domain/marker/Marker';

import {
  BOARD_BACKUP_FORMAT,
  boardBackupFileName,
  boardBackupOf,
  readBoardBackup,
} from '@/domain/backup/BoardBackup';

import { itemAt } from '../support/itemAt';

function folder(
  id: string,
  markerIds: string[],
  overrides: Partial<MarkerGroup> = {},
): MarkerGroup {
  return {
    color: '#3b82f6',
    hidden: false,
    id,
    markerIds,
    name: id,
    ...overrides,
  };
}

function marker(id: string, overrides: Partial<Marker> = {}): Marker {
  return {
    color: '#ef4444',
    icon: 'station',
    id,
    label: id,
    position: [-46.6, -23.5],
    ...overrides,
  };
}

const EXPORTED_AT = new Date('2026-11-29T12:00:00Z');

describe('boardBackupOf', () => {
  it('records the board with its city, date, format and version', () => {
    const board: Board = {
      groups: [folder('line', ['a'])],
      markers: [marker('a')],
    };
    expect(boardBackupOf(board, 'RMSP', EXPORTED_AT)).toEqual({
      city: 'RMSP',
      exportedAt: '2026-11-29T12:00:00.000Z',
      format: BOARD_BACKUP_FORMAT,
      groups: [folder('line', ['a'])],
      markers: [marker('a')],
      version: 1,
    });
  });

  it('leaves out the legacy folder link the markers carry in storage', () => {
    const backup = boardBackupOf(
      {
        groups: [],
        markers: [marker('a', { groupId: 'line' })],
      },
      null,
      EXPORTED_AT,
    );
    expect(backup.markers[0]).not.toHaveProperty('groupId');
  });

  it('copies the board instead of holding on to it', () => {
    const board: Board = {
      groups: [folder('line', ['a'])],
      markers: [marker('a')],
    };
    const backup = boardBackupOf(board, null, EXPORTED_AT);
    itemAt(backup.groups, 0).markerIds.push('b');
    itemAt(backup.markers, 0).position[0] = 0;
    expect(itemAt(board.groups, 0).markerIds).toEqual(['a']);
    expect(itemAt(board.markers, 0).position).toEqual([-46.6, -23.5]);
  });
});

describe('boardBackupFileName', () => {
  const LATE_EVENING = new Date(2026, 10, 28, 23, 30);

  it('names the file after the city and the local day', () => {
    expect(boardBackupFileName('RMSP', LATE_EVENING)).toBe('map-markers-RMSP-2026-11-28.json');
  });

  it('names it after the day alone when the city is unknown', () => {
    expect(boardBackupFileName(null, new Date(2026, 0, 5, 8))).toBe('map-markers-2026-01-05.json');
  });
});

describe('readBoardBackup', () => {
  it('reads back what was exported', () => {
    const board: Board = {
      groups: [folder('line', ['a', 'b'])],
      markers: [marker('a'), marker('b')],
    };
    const contents = JSON.stringify(boardBackupOf(board, 'RMSP', EXPORTED_AT));
    const reading = readBoardBackup(JSON.parse(contents));
    expect(reading).toEqual({
      board,
      ok: true,
    });
  });

  it.each([
    ['a list', []],
    ['a number', 42],
    ['null', null],
    [
      'another format',
      {
        format: 'something-else',
        markers: [marker('a')],
      },
    ],
    ['an object without markers', { groups: [] }],
  ])('rejects %s', (_case, raw) => {
    expect(readBoardBackup(raw)).toEqual({
      ok: false,
      reason: 'This file is not a Map Markers export.',
    });
  });

  it('rejects a file from a newer version of the mod', () => {
    expect(
      readBoardBackup({
        format: BOARD_BACKUP_FORMAT,
        markers: [marker('a')],
        version: 2,
      }),
    ).toEqual({
      ok: false,
      reason: 'This file was exported by a newer version of Map Markers.',
    });
  });

  it('rejects a file with no usable marker', () => {
    expect(readBoardBackup({ markers: [{ label: 'no position' }] })).toEqual({
      ok: false,
      reason: 'This file has no markers.',
    });
  });

  it('reads a board copied out of the mod s storage, folders linked the old way included', () => {
    const reading = readBoardBackup({
      groups: [
        {
          color: null,
          hidden: false,
          id: 'line',
          name: 'Line 1',
        },
      ],
      markers: [marker('a', { groupId: 'line' }), marker('b', { groupId: 'line' })],
      version: 1,
    });
    expect(reading).toEqual({
      board: {
        groups: [
          folder('line', ['a', 'b'], {
            color: null,
            name: 'Line 1',
          }),
        ],
        markers: [marker('a'), marker('b')],
      },
      ok: true,
    });
  });

  it('drops from a folder the markers the file does not hold, and repeats', () => {
    const reading = readBoardBackup({
      groups: [folder('line', ['a', 'gone', 'a'])],
      markers: [marker('a')],
    });
    expect(reading.ok && itemAt(reading.board.groups, 0).markerIds).toEqual(['a']);
  });

  it('reads a file with markers and no folders', () => {
    expect(readBoardBackup({ markers: [marker('a')] })).toEqual({
      board: {
        groups: [],
        markers: [marker('a')],
      },
      ok: true,
    });
  });
});
