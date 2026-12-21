import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MarkerGroup } from '@/domain/group/MarkerGroup';
import type { Marker } from '@/domain/marker/Marker';

import { MarkerStore } from '@/application/MarkerStore';
import { MarkerRepository } from '@/infrastructure/persistence/MarkerRepository';
import { createModStorage } from '@/infrastructure/persistence/ModStorage';

const PERSIST_DEBOUNCE_MS = 250;

interface SessionState {
  city: null | string;
  save: null | string;
  session: null | string;
}

function labels(store: MarkerStore): string[] {
  return store.all().map((marker) => marker.label);
}

function storedGroup(name: string): MarkerGroup {
  return {
    color: null,
    hidden: false,
    id: `group-${name}`,
    markerIds: [],
    name,
  };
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

function storeFor(repository: MarkerRepository, state: SessionState): MarkerStore {
  const session = {
    cityCode: () => state.city,
    saveId: () => state.save,
    sessionId: () => state.session,
  };

  return new MarkerStore(repository, session as never);
}

describe('MarkerStore session scoping', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();

    return () => vi.useRealTimers();
  });

  it('opens the playthrough board on a reopened autosave even when the city cache holds another game', async () => {
    const repository = new MarkerRepository(createModStorage());
    await repository.saveForSession('playthrough-a', [storedMarker('Sé')], 'RMSP');
    await repository.saveGroupsForSession('playthrough-a', [storedGroup('Line 1')], 'RMSP');
    await repository.saveRecent('RMSP', [storedMarker('another game')]);

    const store = storeFor(repository, {
      city: 'RMSP',
      save: '/saves/_auto__NEW.metro',
      session: 'playthrough-a',
    });
    await store.sync();

    expect(labels(store)).toEqual(['Sé']);
    expect(store.groups().map((group) => group.name)).toEqual(['Line 1']);
  });

  it('keeps the board filed under the loaded save ahead of the playthrough board', async () => {
    const repository = new MarkerRepository(createModStorage());
    await repository.saveForSave('/saves/older.metro', [storedMarker('as saved then')], 'RMSP');
    await repository.saveForSession('playthrough-a', [storedMarker('latest')], 'RMSP');

    const store = storeFor(repository, {
      city: 'RMSP',
      save: '/saves/older.metro',
      session: 'playthrough-a',
    });
    await store.sync();

    expect(labels(store)).toEqual(['as saved then']);
  });

  it('falls back to the city cache for a save that predates the session id', async () => {
    const repository = new MarkerRepository(createModStorage());
    await repository.saveRecent('RMSP', [storedMarker('cached')]);

    const store = storeFor(repository, {
      city: 'RMSP',
      save: '/saves/old.metro',
      session: 'fresh-each-load',
    });
    await store.sync();

    expect(labels(store)).toEqual(['cached']);
  });

  it('files every edit under the playthrough as well', async () => {
    const repository = new MarkerRepository(createModStorage());
    const store = storeFor(repository, {
      city: 'RMSP',
      save: null,
      session: 'playthrough-a',
    });
    await store.sync();

    store.add([-46.63, -23.55], { label: 'Luz' });
    await vi.advanceTimersByTimeAsync(PERSIST_DEBOUNCE_MS);

    expect(
      (await repository.loadForSession('playthrough-a')).map((marker) => marker.label),
    ).toEqual(['Luz']);
  });

  it('reloads when the game restores the saved session id after the city loaded', async () => {
    const repository = new MarkerRepository(createModStorage());
    await repository.saveForSession('restored', [storedMarker('restored board')], 'RMSP');
    vi.advanceTimersByTime(60_000);
    await repository.saveRecent('RMSP', [storedMarker('city cache')]);
    const state: SessionState = {
      city: 'RMSP',
      save: null,
      session: 'transient',
    };
    const store = storeFor(repository, state);
    await store.sync();
    expect(labels(store)).toEqual(['city cache']);

    state.session = 'restored';
    await store.sync();

    expect(labels(store)).toEqual(['restored board']);
  });

  it('starts a brand-new game empty without reading the city cache', async () => {
    const repository = new MarkerRepository(createModStorage());
    await repository.saveRecent('RMSP', [storedMarker('previous game')]);
    const store = storeFor(repository, {
      city: 'RMSP',
      save: null,
      session: 'new-game',
    });

    store.startNewGame();
    await store.sync();

    expect(labels(store)).toEqual([]);
  });
});
