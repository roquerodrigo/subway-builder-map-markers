import { describe, expect, it } from 'vitest';

import { BoardTransfer } from '@/application/BoardTransfer';
import { MarkerStore } from '@/application/MarkerStore';
import { MarkerRepository } from '@/infrastructure/persistence/MarkerRepository';
import { createModStorage } from '@/infrastructure/persistence/ModStorage';

import saoPaulo from '../../examples/sao-paulo-rail-network.json';

describe('the São Paulo example board', () => {
  it('imports as the city s rail network, one folder per line', () => {
    const session = {
      cityCode: () => 'RMSP',
      saveId: () => null,
      sessionId: () => null,
    };
    const store = new MarkerStore(new MarkerRepository(createModStorage()), session as never);
    const transfer = new BoardTransfer(
      store,
      () => 'RMSP',
      () => undefined,
    );

    const outcome = transfer.importBoard(JSON.stringify(saoPaulo));

    expect(outcome).toEqual({
      folders: 22,
      markers: 328,
      ok: true,
    });
    const lineOne = store.groups().find((group) => group.name === 'Linha 1 Azul');
    const labels = new Map(store.all().map((marker) => [marker.id, marker.label]));
    expect(lineOne?.markerIds.map((id) => labels.get(id))).toEqual(
      expect.arrayContaining(['Jabaquara', 'Sé', 'Tucuruvi']),
    );
    expect(labels.get(lineOne?.markerIds[0] ?? '')).toBe('Jabaquara');
  });
});
