import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Marker } from '@/domain/marker/Marker';
import type { ModStorage } from '@/infrastructure/persistence/ModStorage';

import { DEFAULT_MARKER_ICON } from '@/domain/marker/MarkerIconSet';
import { MarkerRepository } from '@/infrastructure/persistence/MarkerRepository';

import { itemAt } from '../support/itemAt';

interface MemoryStorage extends ModStorage {
  entries: Map<string, unknown>;
}

function createMemoryStorage(): MemoryStorage {
  const entries = new Map<string, unknown>();

  return {
    delete: (key) => {
      entries.delete(key);

      return Promise.resolve();
    },
    entries,
    get: <T>(key: string, fallback: T): Promise<T> =>
      Promise.resolve(entries.has(key) ? (entries.get(key) as T) : fallback),
    keys: () => Promise.resolve([...entries.keys()]),
    set: (key, value) => {
      entries.set(key, value);

      return Promise.resolve();
    },
  };
}

function marker(overrides: Partial<Marker> = {}): Marker {
  return {
    color: '#ef4444',
    icon: DEFAULT_MARKER_ICON,
    id: 'marker-1',
    label: 'North',
    position: [-46.6, -23.5],
    ...overrides,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('MarkerRepository', () => {
  it('round-trips the markers of a save', async () => {
    const repository = new MarkerRepository(createMemoryStorage());
    await repository.saveForSave('save-a', [marker()], null);
    expect(await repository.loadForSave('save-a')).toEqual([marker()]);
  });

  it('round-trips the recent markers of a city', async () => {
    const repository = new MarkerRepository(createMemoryStorage());
    await repository.saveRecent('sao-paulo', [marker()]);
    expect(await repository.loadRecent('sao-paulo')).toEqual([marker()]);
  });

  it('keeps the save bucket and the city cache in separate keys', async () => {
    const storage = createMemoryStorage();
    const repository = new MarkerRepository(storage);
    await repository.saveForSave('sao-paulo', [marker({ label: 'from the save' })], null);
    await repository.saveRecent('sao-paulo', [marker({ label: 'from the cache' })]);
    expect([...storage.entries.keys()]).toEqual(['save:sao-paulo', 'recent:sao-paulo']);
  });

  it('round-trips the markers and folders of a playthrough under their own keys', async () => {
    const storage = createMemoryStorage();
    const repository = new MarkerRepository(storage);
    const folder = {
      color: null,
      hidden: false,
      id: 'group-1',
      markerIds: ['marker-1'],
      name: 'Line 1',
    };
    await repository.saveForSession('session-a', [marker()], 'RMSP');
    await repository.saveGroupsForSession('session-a', [folder], 'RMSP');
    expect(await repository.loadForSession('session-a')).toEqual([marker()]);
    expect(await repository.loadGroupsForSession('session-a')).toEqual([folder]);
    expect([...storage.entries.keys()]).toEqual(['session:session-a', 'groups:session:session-a']);
  });

  it('recovers a stranded board from a playthrough bucket', async () => {
    const repository = new MarkerRepository(createMemoryStorage());
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await repository.saveForSession(
      'session-a',
      [marker({ label: 'kept by the session' })],
      'RMSP',
    );
    const recovered = await repository.loadLatestForCity('RMSP');
    expect(recovered?.markers.map((stored) => stored.label)).toEqual(['kept by the session']);
  });

  it('recovers the fuller board when no bucket says when it was written', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const storage = createMemoryStorage();
    const bucketOf = (...labels: string[]): object => ({
      city: 'RMSP',
      markers: labels.map((label) => marker({ label })),
      version: 1,
    });
    storage.entries.set('save:save-a', bucketOf('one'));
    storage.entries.set('save:save-b', bucketOf('one', 'two', 'three'));
    storage.entries.set('save:save-c', bucketOf('one', 'two'));
    const recovered = await new MarkerRepository(storage).loadLatestForCity('RMSP');
    expect(recovered?.markers.map((stored) => stored.label)).toEqual(['one', 'two', 'three']);
  });

  it('stores a schema version alongside the markers', async () => {
    const storage = createMemoryStorage();
    const repository = new MarkerRepository(storage);
    await repository.saveForSave('save-a', [marker()], null);
    expect(storage.entries.get('save:save-a')).toEqual({
      markers: [marker()],
      savedAt: expect.any(Number) as number,
      version: 1,
    });
  });

  it('reads nothing for a save that was never written', async () => {
    const repository = new MarkerRepository(createMemoryStorage());
    expect(await repository.loadForSave('unknown')).toEqual([]);
  });

  it('reads nothing for a city that was never written', async () => {
    const repository = new MarkerRepository(createMemoryStorage());
    expect(await repository.loadRecent('unknown')).toEqual([]);
  });

  it('keeps a save bucket and the city cache apart', async () => {
    const repository = new MarkerRepository(createMemoryStorage());
    await repository.saveForSave('save-a', [marker({ label: 'own' })], null);
    await repository.saveRecent('sao-paulo', [marker({ label: 'cached' })]);
    expect(itemAt(await repository.loadForSave('save-a'), 0).label).toBe('own');
    expect(itemAt(await repository.loadRecent('sao-paulo'), 0).label).toBe('cached');
  });

  it('does not warn about a bucket that is simply empty', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const repository = new MarkerRepository(createMemoryStorage());
    await repository.loadForSave('unknown');
    expect(warn).not.toHaveBeenCalled();
  });

  it('discards a payload written by an unknown schema version', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const storage = createMemoryStorage();
    storage.entries.set('save:save-a', {
      markers: [marker()],
      version: 99,
    });
    const repository = new MarkerRepository(storage);
    expect(await repository.loadForSave('save-a')).toEqual([]);
    expect(warn).toHaveBeenCalled();
  });

  it('discards a payload whose markers are not a list', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const storage = createMemoryStorage();
    storage.entries.set('recent:sao-paulo', {
      markers: 'not a list',
      version: 1,
    });
    const repository = new MarkerRepository(storage);
    expect(await repository.loadRecent('sao-paulo')).toEqual([]);
  });

  it('drops the entries of a payload that are not marker-shaped', async () => {
    const storage = createMemoryStorage();
    storage.entries.set('save:save-a', {
      markers: [
        null,
        'a string',
        42,
        { label: 'no position' },
        { position: [1] },
        { position: [1, 2, 3] },
        { position: ['1', 2] },
        { position: [1, '2'] },
        marker(),
      ],
      version: 1,
    });
    const repository = new MarkerRepository(storage);
    expect(await repository.loadForSave('save-a')).toEqual([marker()]);
  });

  it('heals a marker whose icon is unknown', async () => {
    const storage = createMemoryStorage();
    storage.entries.set('save:save-a', {
      markers: [
        {
          ...marker(),
          icon: 'no-such-icon',
        },
      ],
      version: 1,
    });
    const repository = new MarkerRepository(storage);
    const healed = itemAt(await repository.loadForSave('save-a'), 0);
    expect(healed.icon).toBe(DEFAULT_MARKER_ICON);
  });

  it('heals a marker whose optional fields are missing or mistyped', async () => {
    const storage = createMemoryStorage();
    storage.entries.set('save:save-a', {
      markers: [
        {
          color: 7,
          label: null,
          position: [-46.6, -23.5],
        },
      ],
      version: 1,
    });
    const repository = new MarkerRepository(storage);
    const healed = itemAt(await repository.loadForSave('save-a'), 0);
    expect(healed).toEqual({
      color: '#3b82f6',
      icon: DEFAULT_MARKER_ICON,
      id: expect.stringMatching(/^m-/) as string,
      label: '',
      position: [-46.6, -23.5],
    });
  });

  it('keeps the id of a marker that already has one', async () => {
    const storage = createMemoryStorage();
    storage.entries.set('save:save-a', {
      markers: [
        {
          ...marker(),
          id: 'kept-id',
        },
      ],
      version: 1,
    });
    const repository = new MarkerRepository(storage);
    const healed = itemAt(await repository.loadForSave('save-a'), 0);
    expect(healed.id).toBe('kept-id');
  });

  it('copies the position instead of holding on to the stored array', async () => {
    const storage = createMemoryStorage();
    const stored = {
      ...marker(),
      position: [1, 2],
    };
    storage.entries.set('save:save-a', {
      markers: [stored],
      version: 1,
    });
    const repository = new MarkerRepository(storage);
    const loaded = itemAt(await repository.loadForSave('save-a'), 0);
    expect(loaded.position).not.toBe(stored.position);
    expect(loaded.position).toEqual([1, 2]);
  });
});
