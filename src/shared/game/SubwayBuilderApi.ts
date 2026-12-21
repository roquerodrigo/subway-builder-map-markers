import type * as ReactNamespace from 'react';

import type { GlMap } from '@/shared/game/GlMap';

export interface FloatingPanelConfig {
  defaultHeight?: number;
  defaultWidth?: number;
  icon: string;
  id: string;
  minHeight?: number;
  minWidth?: number;
  render: (props: { height?: number; width?: number }) => unknown;
  title: string;
  tooltip: string;
}

// The public modding API (window.SubwayBuilderAPI). Only the namespaces/members
// this mod actually uses are typed; all are optional and feature-detected. The
// map work goes through utils.getMap() (a Mapbox/MapLibre GL instance, typed as
// GlMap at the call sites), the panel through ui.addFloatingPanel, and the
// save/load hooks (which pass a save name) drive per-save marker scoping.
export interface SubwayBuilderApi {
  gameState?: { getGameSessionId?: () => null | string };
  hooks?: Record<string, ((callback: (arg?: string) => void) => void) | undefined>;
  ui?: {
    addFloatingPanel?: (config: FloatingPanelConfig) => void;
    // 'dark' | 'light' — the theme actually showing, with the game's "system" setting
    // already resolved. The route outline follows it, since it contrasts with the map.
    getResolvedTheme?: () => string;
    showNotification?: (message: string, kind?: string) => void;
  };
  utils?: {
    getCityCode?: () => string;
    getMap?: () => GlMap | null | undefined;
    React?: typeof ReactNamespace;
  };
}
