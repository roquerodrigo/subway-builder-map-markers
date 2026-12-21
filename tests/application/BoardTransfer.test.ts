import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Marker } from '@/domain/marker/Marker';

import { BoardTransfer } from '@/application/BoardTransfer';
import { MarkerStore } from '@/application/MarkerStore';
import { BOARD_BACKUP_FORMAT } from '@/domain/backup/BoardBackup';
import { MarkerRepository } from '@/infrastructure/persistence/MarkerRepository';
import { createModStorage } from '@/infrastructure/persistence/ModStorage';

import { itemAt } from '../support/itemAt';

const EXPORTED_AT = new Date(2026, 10, 29, 12);

function newStore(): MarkerStore {
  const session = {
    cityCode: () => 'RMSP',
    saveId: () => null,
    sessionId: () => null,
  };

  return new MarkerStore(new MarkerRepository(createModStorage()), session as never);
}

function storedMarker(label: string): Marker {
  return {
    color: '#ef4444',
    icon: 'station',
    id: `id-${label}`,
    label,
    position: [-46.6, -23.5],
  };
}

describe('BoardTransfer', () => {
  let store: MarkerStore;
  let saveFile: ReturnType<typeof vi.fn<(fileName: string, contents: string) => void>>;
  let transfer: BoardTransfer;

  beforeEach(() => {
    window.localStorage.clear();
    store = newStore();
    saveFile = vi.fn<(fileName: string, contents: string) => void>();
    transfer = new BoardTransfer(
      store,
      () => 'RMSP',
      saveFile,
      () => EXPORTED_AT,
    );
  });

  it('has nothing to export from an empty board', () => {
    expect(transfer.exportBoard()).toEqual({
      ok: false,
      reason: 'There are no markers to export.',
    });
    expect(saveFile).not.toHaveBeenCalled();
  });

  it('saves the board as a JSON file named after the city and the day', () => {
    const marker = store.add([-46.63, -23.55], { label: 'Luz' });
    const line = store.addGroup('Line 1', '#3b82f6');
    store.addToGroup(marker.id, line.id);

    expect(transfer.exportBoard()).toEqual({
      fileName: 'map-markers-RMSP-2026-11-29.json',
      markers: 1,
      ok: true,
    });
    const [fileName, contents] = itemAt(saveFile.mock.calls, 0);
    expect(fileName).toBe('map-markers-RMSP-2026-11-29.json');
    const saved = JSON.parse(contents) as Record<string, unknown>;
    expect(saved).toMatchObject({
      city: 'RMSP',
      format: BOARD_BACKUP_FORMAT,
      version: 1,
    });
    expect(saved.groups).toEqual([
      expect.objectContaining({
        markerIds: [marker.id],
        name: 'Line 1',
      }),
    ]);
  });

  it('replaces another game s board with the exported one', () => {
    const marker = store.add([-46.63, -23.55], { label: 'Luz' });
    store.addToGroup(marker.id, store.addGroup('Line 1', '#3b82f6').id);
    transfer.exportBoard();
    const other = newStore();
    other.add([-46.6, -23.6], { label: 'already here' });
    other.addGroup('Old folder');

    const outcome = new BoardTransfer(other, () => 'RMSP', saveFile).importBoard(
      itemAt(saveFile.mock.calls, 0)[1],
    );

    expect(outcome).toEqual({
      folders: 1,
      markers: 1,
      ok: true,
    });
    expect(other.all().map((imported) => imported.label)).toEqual(['Luz']);
    expect(other.groups().map((group) => group.name)).toEqual(['Line 1']);
    expect(itemAt(other.groups(), 0).markerIds).toEqual([itemAt(other.all(), 0).id]);
  });

  it('leaves the board as it was when a file is imported into the board it came from', () => {
    store.add([-46.63, -23.55], { label: 'Luz' });
    store.addGroup('Line 1');
    transfer.exportBoard();
    transfer.importBoard(itemAt(saveFile.mock.calls, 0)[1]);
    transfer.importBoard(itemAt(saveFile.mock.calls, 0)[1]);
    expect(store.all().map((marker) => marker.label)).toEqual(['Luz']);
    expect(store.groups().map((group) => group.name)).toEqual(['Line 1']);
  });

  it('counts the markers an import would replace', () => {
    expect(transfer.boardSize()).toBe(0);
    store.add([-46.63, -23.55], { label: 'Luz' });
    expect(transfer.boardSize()).toBe(1);
  });

  it('refuses a file that is not JSON and leaves the board alone', () => {
    store.add([-46.63, -23.55], { label: 'Luz' });
    expect(transfer.importBoard('{ not json')).toEqual({
      ok: false,
      reason: 'This file is not valid JSON.',
    });
    expect(store.all()).toHaveLength(1);
  });

  it('passes on why a file is not usable', () => {
    expect(transfer.importBoard(JSON.stringify({ markers: [] }))).toEqual({
      ok: false,
      reason: 'This file has no markers.',
    });
  });

  it('imports a board copied out of the mod s storage', () => {
    const outcome = transfer.importBoard(
      JSON.stringify({
        markers: [storedMarker('Sé')],
        version: 1,
      }),
    );
    expect(outcome).toEqual({
      folders: 0,
      markers: 1,
      ok: true,
    });
    expect(store.all().map((marker) => marker.label)).toEqual(['Sé']);
  });
});
