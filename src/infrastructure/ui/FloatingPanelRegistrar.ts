import type { SubwayBuilderApi } from '@/shared/game/SubwayBuilderApi';

import { isReactAvailable } from '@/infrastructure/ui/react';
import { logger } from '@/shared/Logger';

const PANEL_ID = 'map-markers';
const GAME_START_HOOKS = ['onGameInit', 'onGameLoaded', 'onCityLoad', 'onMapReady'];
const GAME_END_HOOK = 'onGameEnd';

// addFloatingPanel upserts by id and remounts on every call, which closes an open panel,
// and the game clears every mod's UI on onGameEnd only. So the panel is registered once
// per game: at load, and again on the first start hook after a game ended.
export class FloatingPanelRegistrar {
  private registeredSinceGameEnd = false;

  constructor(
    private readonly api: SubwayBuilderApi,
    private readonly render: (props: { height?: number; width?: number }) => unknown,
    private readonly onLifecycle: () => void,
  ) {}

  installLifecycleHooks(): void {
    for (const name of GAME_START_HOOKS) {
      this.on(name, () => {
        this.register();
        this.onLifecycle();
      });
    }
    this.on(GAME_END_HOOK, () => {
      this.registeredSinceGameEnd = false;
    });
  }

  register(): void {
    if (this.registeredSinceGameEnd) {
      return;
    }
    const ui = this.api.ui;
    if (!ui || typeof ui.addFloatingPanel !== 'function' || !isReactAvailable()) {
      logger.error('api.ui.addFloatingPanel / React unavailable — mod disabled.');

      return;
    }
    ui.addFloatingPanel({
      defaultHeight: 560,
      defaultWidth: 380,
      icon: 'MapPin',
      id: PANEL_ID,
      minHeight: 360,
      minWidth: 300,
      render: this.render,
      title: 'Map Markers',
      tooltip: 'Map Markers',
    });
    this.registeredSinceGameEnd = true;
  }

  private on(name: string, handler: () => void): void {
    const hooks = this.api.hooks;
    const hook = hooks?.[name];
    if (typeof hook !== 'function') {
      return;
    }
    try {
      hook.call(hooks, handler);
    } catch (error) {
      logger.warn(`could not install the ${name} hook:`, error);
    }
  }
}
