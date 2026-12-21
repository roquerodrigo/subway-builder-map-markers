import { afterEach, describe, expect, it, vi } from 'vitest';

import { StationNamingSchemeSetting } from '@/infrastructure/game/StationNamingSchemeSetting';

function withBridge(getSetting?: (key: string) => Promise<unknown>): void {
  window.electron = {
    getSetting,
    invoke: vi.fn(),
  };
}

afterEach(() => {
  delete window.electron;
});

describe('StationNamingSchemeSetting', () => {
  it('starts on the game default, the cross street', () => {
    expect(new StationNamingSchemeSetting().current()).toBe('cross-street');
  });

  it('reads the scheme the player picked', async () => {
    const getSetting = vi.fn(() =>
      Promise.resolve({
        success: true,
        value: 'intersection',
      }),
    );
    withBridge(getSetting);
    const setting = new StationNamingSchemeSetting();
    await setting.refresh();
    expect(getSetting).toHaveBeenCalledWith('stationNamingScheme');
    expect(setting.current()).toBe('intersection');
  });

  it('falls back to the default for a setting the player never changed', async () => {
    withBridge(() =>
      Promise.resolve({
        success: true,
        value: 'intersection',
      }),
    );
    const setting = new StationNamingSchemeSetting();
    await setting.refresh();
    withBridge(() => Promise.resolve({ success: true }));
    await setting.refresh();
    expect(setting.current()).toBe('cross-street');
  });

  it('ignores a scheme it does not know', async () => {
    withBridge(() =>
      Promise.resolve({
        success: true,
        value: 'alphabetical',
      }),
    );
    const setting = new StationNamingSchemeSetting();
    await setting.refresh();
    expect(setting.current()).toBe('cross-street');
  });

  it('ignores a failed read', async () => {
    withBridge(() =>
      Promise.resolve({
        success: false,
        value: 'intersection',
      }),
    );
    const setting = new StationNamingSchemeSetting();
    await setting.refresh();
    expect(setting.current()).toBe('cross-street');
  });

  it('falls back to the default when the bridge rejects', async () => {
    withBridge(() => Promise.reject(new Error('ipc closed')));
    const setting = new StationNamingSchemeSetting();
    await setting.refresh();
    expect(setting.current()).toBe('cross-street');
  });

  it('keeps the default without a bridge that reads settings', async () => {
    withBridge();
    const setting = new StationNamingSchemeSetting();
    await setting.refresh();
    expect(setting.current()).toBe('cross-street');
  });
});
