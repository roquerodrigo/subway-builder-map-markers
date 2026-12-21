import type { Mock } from 'vitest';

import { vi } from 'vitest';

import type { GlMap, LngLat, LngLatLike, MapMouseEvent, Point } from '@/shared/game/GlMap';

import { isRecord } from '@/shared/isRecord';

// Pixels per degree. The default keeps the numbers in a test readable (a marker at
// lng 1 sits at x 100), but makes one pixel worth a kilometre on the ground — so a
// test about metres (the spacing snap) passes a finer scale instead.
const DEFAULT_SCALE = 100;
// Well above the thresholds where the badges drop out, so a test that says nothing
// about zoom sees every badge.
const DEFAULT_ZOOM = 14;
const ORIGIN_EVENT: MapMouseEvent = {
  lngLat: {
    lat: 0,
    lng: 0,
  },
};

// The map's own container is offset from the viewport, so a test can tell a client
// coordinate apart from the map-relative one a drag has to convert it into.
export const MAP_RECT_LEFT = 20;
export const MAP_RECT_TOP = 10;

export interface FakeGlMap extends GlMap {
  addLayer: Mock<(layer: unknown, beforeId?: string) => void>;
  addSource: Mock<(id: string, source: unknown) => void>;
  // Knobs for the failure modes the real map has: a style that is not ready yet, a
  // map instance whose canvas is already gone.
  addSourceFailures: number;
  breakCanvasContainer: boolean;
  breakGetSource: boolean;
  canvasContainer: HTMLElement;
  dragPan: { disable: Mock<() => void>; enable: Mock<() => void> };
  easeTo: Mock<(options: { center: LngLatLike; duration?: number; zoom?: number }) => void>;
  emit: (type: string, event?: MapMouseEvent) => void;
  getCanvasContainer: Mock<() => HTMLElement>;
  isStyleLoaded: Mock<() => boolean>;
  layerOrder: string[];
  layers: Map<string, RecordedLayer>;

  listenerCount: (type: string) => number;
  mapContainer: HTMLElement;
  off: Mock<(type: string, listener: MapListener) => void>;
  on: Mock<(type: string, listener: MapListener) => void>;
  once: Mock<(type: string, listener: MapListener) => void>;

  pan: (deltaX: number, deltaY: number) => void;
  project: Mock<(lngLat: LngLatLike) => Point>;
  setFilter: Mock<(layerId: string, filter: unknown) => void>;
  setPaintProperty: Mock<(layerId: string, name: string, value: unknown) => void>;

  sourceData: (id: string) => unknown;
  sources: Map<string, FakeSource>;
  styleLoaded: boolean;
  unproject: Mock<(point: [number, number]) => LngLat>;
  // The zoom the fake reports; tests move it to cross the thresholds at which the
  // badges and their names drop out.
  zoom: number;
}

export interface FakeSource {
  data: unknown;
  setData: Mock<(data: unknown) => void>;
}

export interface RecordedLayer {
  filter?: unknown;
  id: string;
  layout?: Record<string, unknown>;
  paint: Record<string, unknown>;
  source: string;
  type: string;
}

type MapListener = (event: MapMouseEvent) => void;

// A stand-in for the Mapbox/MapLibre GL instance the game hands out
// (api.utils.getMap()), implementing only the surface typed in GlMap. Its
// projection is a plain invertible linear mapping, so a test can assert a badge's
// pixels from a lng/lat and read a drop's lng/lat back out of the pixels.
export function createFakeGlMap(options: { scale?: number } = {}): FakeGlMap {
  const { canvasContainer, mapContainer } = createContainers();

  const map: FakeGlMap = {
    ...createMapEvents(),
    ...createProjection(options.scale ?? DEFAULT_SCALE),
    addLayer: vi.fn((layer: unknown): void => {
      if (!isRecordedLayer(layer)) {
        throw new Error('expected a layer with an id and paint');
      }
      map.layers.set(layer.id, {
        ...layer,
        paint: { ...layer.paint },
      });
      map.layerOrder.push(layer.id);
    }),
    addSource: vi.fn((id: string, source: unknown): void => {
      if (map.addSourceFailures > 0) {
        map.addSourceFailures--;
        throw new Error('style is not done loading');
      }
      const entry: FakeSource = {
        data: isRecord(source) ? source.data : undefined,
        setData: vi.fn((data: unknown): void => {
          entry.data = data;
        }),
      };
      map.sources.set(id, entry);
    }),
    addSourceFailures: 0,
    breakCanvasContainer: false,

    breakGetSource: false,
    canvasContainer,
    dragPan: {
      disable: vi.fn(),
      enable: vi.fn(),
    },
    easeTo: vi.fn(),
    getCanvasContainer: vi.fn((): HTMLElement => {
      if (map.breakCanvasContainer) {
        throw new Error('the map has no canvas container');
      }

      return canvasContainer;
    }),
    getCenter: (): LngLat => ({
      lat: 0,
      lng: 0,
    }),

    getContainer: (): HTMLElement => mapContainer,
    getLayer: (id: string): RecordedLayer | undefined => map.layers.get(id),
    getSource: (id: string): FakeSource | undefined => {
      if (map.breakGetSource) {
        throw new Error('the style is not loaded');
      }

      return map.sources.get(id);
    },

    getZoom: (): number => map.zoom,

    isStyleLoaded: vi.fn((): boolean => map.styleLoaded),

    layerOrder: [],

    layers: new Map(),

    mapContainer,

    setFilter: vi.fn((layerId: string, filter: unknown): void => {
      const layer = map.layers.get(layerId);
      if (layer) {
        layer.filter = filter;
      }
    }),
    setPaintProperty: vi.fn((layerId: string, name: string, value: unknown): void => {
      const layer = map.layers.get(layerId);
      if (layer) {
        layer.paint[name] = value;
      }
    }),

    sourceData: (id: string): unknown => map.sources.get(id)?.data,

    sources: new Map(),

    styleLoaded: true,

    zoom: DEFAULT_ZOOM,
  };

  return map;
}

function createContainers(): Pick<FakeGlMap, 'canvasContainer' | 'mapContainer'> {
  const mapContainer = document.createElement('div');
  const canvasContainer = document.createElement('div');
  mapContainer.appendChild(canvasContainer);
  document.body.appendChild(mapContainer);
  mapContainer.getBoundingClientRect = (): DOMRect => ({
    bottom: MAP_RECT_TOP + 600,
    height: 600,
    left: MAP_RECT_LEFT,
    right: MAP_RECT_LEFT + 800,
    toJSON: () => ({}),
    top: MAP_RECT_TOP,
    width: 800,
    x: MAP_RECT_LEFT,
    y: MAP_RECT_TOP,
  });

  return {
    canvasContainer,
    mapContainer,
  };
}

function createMapEvents(): Pick<FakeGlMap, 'emit' | 'listenerCount' | 'off' | 'on' | 'once'> {
  const listeners = new Map<string, Set<MapListener>>();
  const onceListeners = new Map<string, Set<MapListener>>();

  const register = (
    registry: Map<string, Set<MapListener>>,
    type: string,
    listener: MapListener,
  ): void => {
    const set = registry.get(type) ?? new Set<MapListener>();
    set.add(listener);
    registry.set(type, set);
  };

  return {
    // Both sets are copied first: a listener may subscribe or unsubscribe as it runs.
    emit: (type: string, event: MapMouseEvent = ORIGIN_EVENT): void => {
      const current = Array.from(listeners.get(type) ?? []);
      current.forEach((listener) => {
        listener(event);
      });
      const pending = Array.from(onceListeners.get(type) ?? []);
      onceListeners.delete(type);
      pending.forEach((listener) => {
        listener(event);
      });
    },
    listenerCount: (type: string): number =>
      (listeners.get(type)?.size ?? 0) + (onceListeners.get(type)?.size ?? 0),

    off: vi.fn((type: string, listener: MapListener): void => {
      listeners.get(type)?.delete(listener);
      onceListeners.get(type)?.delete(listener);
    }),

    on: vi.fn((type: string, listener: MapListener): void => {
      register(listeners, type, listener);
    }),

    once: vi.fn((type: string, listener: MapListener): void => {
      register(onceListeners, type, listener);
    }),
  };
}

function createProjection(scale: number): Pick<FakeGlMap, 'pan' | 'project' | 'unproject'> {
  const offset = {
    x: 0,
    y: 0,
  };

  return {
    pan: (deltaX: number, deltaY: number): void => {
      offset.x += deltaX;
      offset.y += deltaY;
    },

    project: vi.fn((lngLat: LngLatLike): Point => {
      const [lng, lat] = Array.isArray(lngLat) ? lngLat : [lngLat.lng, lngLat.lat];

      return {
        x: lng * scale + offset.x,
        y: -lat * scale + offset.y,
      };
    }),
    unproject: vi.fn((point: [number, number]): LngLat => ({
      lat: (offset.y - point[1]) / scale,
      lng: (point[0] - offset.x) / scale,
    })),
  };
}

function isRecordedLayer(layer: unknown): layer is RecordedLayer {
  return isRecord(layer) && typeof layer.id === 'string' && isRecord(layer.paint);
}
