import type { Mock, MockInstance } from 'vitest';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { FloatingPanelConfig } from '@/shared/game/SubwayBuilderApi';

import { FloatingPanelRegistrar } from '@/infrastructure/ui/FloatingPanelRegistrar';

import { itemAt } from '../../support/itemAt';

const START_HOOKS = ['onGameInit', 'onGameLoaded', 'onCityLoad', 'onMapReady'];
const ALL_HOOKS = [...START_HOOKS, 'onGameEnd'];

type HookCallback = (argument?: string) => void;

interface HooksDouble {
  callbacks: Map<string, HookCallback>;
  hooks: Record<string, (callback: HookCallback) => void>;
}

interface UiDouble {
  addFloatingPanel: Mock<(config: FloatingPanelConfig) => void>;
}

function createHooksDouble(): HooksDouble {
  const callbacks = new Map<string, HookCallback>();
  const hooks: HooksDouble['hooks'] = {};
  for (const name of ALL_HOOKS) {
    hooks[name] = vi.fn((callback: HookCallback) => callbacks.set(name, callback));
  }

  return {
    callbacks,
    hooks,
  };
}

function createUiDouble(): UiDouble {
  return { addFloatingPanel: vi.fn() };
}

let consoleError: MockInstance;

beforeEach(() => {
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  consoleError.mockRestore();
});

describe('FloatingPanelRegistrar register', () => {
  it('registers the panel under the id and icon key the game expects', () => {
    const ui = createUiDouble();
    const render = vi.fn();
    new FloatingPanelRegistrar({ ui }, render, vi.fn()).register();
    expect(ui.addFloatingPanel).toHaveBeenCalledOnce();
    const config = itemAt(ui.addFloatingPanel.mock.calls, 0)[0];
    expect(config.id).toBe('map-markers');
    expect(config.icon).toBe('MapPin');
    expect(config.title).toBe('Map Markers');
    expect(config.render).toBe(render);
  });

  it('registers only once per game, since registering again remounts and closes an open panel', () => {
    const ui = createUiDouble();
    const registrar = new FloatingPanelRegistrar({ ui }, vi.fn(), vi.fn());
    registrar.register();
    registrar.register();
    expect(ui.addFloatingPanel).toHaveBeenCalledOnce();
  });

  it('disables itself with an error when the host exposes no ui namespace', () => {
    new FloatingPanelRegistrar({}, vi.fn(), vi.fn()).register();
    expect(consoleError).toHaveBeenCalledWith(
      '[MapMarkers]',
      expect.stringContaining('mod disabled'),
    );
  });

  it('disables itself with an error when the host cannot add a floating panel', () => {
    new FloatingPanelRegistrar(
      { ui: { addFloatingPanel: undefined } },
      vi.fn(),
      vi.fn(),
    ).register();
    expect(consoleError).toHaveBeenCalledWith(
      '[MapMarkers]',
      expect.stringContaining('mod disabled'),
    );
  });

  it('tries again after a failed registration', () => {
    const addFloatingPanel = vi.fn<(config: unknown) => void>();
    const ui: { addFloatingPanel?: (config: unknown) => void } = {};
    const registrar = new FloatingPanelRegistrar({ ui }, vi.fn(), vi.fn());
    registrar.register();
    ui.addFloatingPanel = addFloatingPanel;
    registrar.register();
    expect(addFloatingPanel).toHaveBeenCalledOnce();
  });

  it('disables itself with an error when the host supplies no React', async () => {
    const host = globalThis as unknown as Record<string, unknown>;
    const original = host.SubwayBuilderAPI;
    host.SubwayBuilderAPI = undefined;
    try {
      vi.resetModules();
      const module = await import('../../../src/infrastructure/ui/FloatingPanelRegistrar');
      const ui = createUiDouble();
      new module.FloatingPanelRegistrar({ ui }, vi.fn(), vi.fn()).register();
      expect(ui.addFloatingPanel).not.toHaveBeenCalled();
      expect(consoleError).toHaveBeenCalledWith(
        '[MapMarkers]',
        expect.stringContaining('React unavailable'),
      );
    } finally {
      host.SubwayBuilderAPI = original;
      vi.resetModules();
    }
  });
});

describe('FloatingPanelRegistrar lifecycle hooks', () => {
  it('does nothing when the host exposes no hooks', () => {
    expect(() => {
      new FloatingPanelRegistrar({}, vi.fn(), vi.fn()).installLifecycleHooks();
    }).not.toThrow();
  });

  it('subscribes to the game start hooks and to the game end', () => {
    const { hooks } = createHooksDouble();
    new FloatingPanelRegistrar(
      {
        hooks,
        ui: createUiDouble(),
      },
      vi.fn(),
      vi.fn(),
    ).installLifecycleHooks();
    for (const name of ALL_HOOKS) {
      expect(hooks[name]).toHaveBeenCalledOnce();
    }
  });

  it('re-syncs the map on every start hook but leaves an already registered panel alone', () => {
    const { callbacks, hooks } = createHooksDouble();
    const ui = createUiDouble();
    const onLifecycle = vi.fn();
    const registrar = new FloatingPanelRegistrar(
      {
        hooks,
        ui,
      },
      vi.fn(),
      onLifecycle,
    );
    registrar.register();
    registrar.installLifecycleHooks();
    for (const name of START_HOOKS) {
      callbacks.get(name)?.();
    }
    expect(ui.addFloatingPanel).toHaveBeenCalledOnce();
    expect(onLifecycle).toHaveBeenCalledTimes(START_HOOKS.length);
  });

  it('registers the panel again on the first start hook after the game ended', () => {
    const { callbacks, hooks } = createHooksDouble();
    const ui = createUiDouble();
    const registrar = new FloatingPanelRegistrar(
      {
        hooks,
        ui,
      },
      vi.fn(),
      vi.fn(),
    );
    registrar.register();
    registrar.installLifecycleHooks();
    callbacks.get('onGameEnd')?.();
    callbacks.get('onCityLoad')?.();
    callbacks.get('onGameLoaded')?.();
    expect(ui.addFloatingPanel).toHaveBeenCalledTimes(2);
  });

  it('skips a hook entry that is not callable', () => {
    const hooks = {
      onCityLoad: vi.fn(),
      onGameInit: undefined,
      onMapReady: undefined,
    };
    expect(() => {
      new FloatingPanelRegistrar(
        {
          hooks,
          ui: createUiDouble(),
        },
        vi.fn(),
        vi.fn(),
      ).installLifecycleHooks();
    }).not.toThrow();
    expect(hooks.onCityLoad).toHaveBeenCalledOnce();
  });

  it('keeps installing the remaining hooks when one of them throws', () => {
    const { hooks } = createHooksDouble();
    hooks.onGameInit = vi.fn(() => {
      throw new Error('hook rejected');
    });
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    new FloatingPanelRegistrar(
      {
        hooks,
        ui: createUiDouble(),
      },
      vi.fn(),
      vi.fn(),
    ).installLifecycleHooks();
    expect(hooks.onCityLoad).toHaveBeenCalledOnce();
    expect(hooks.onGameEnd).toHaveBeenCalledOnce();
    expect(consoleWarn).toHaveBeenCalled();
    consoleWarn.mockRestore();
  });
});
