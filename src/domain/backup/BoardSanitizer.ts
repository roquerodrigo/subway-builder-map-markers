import type { MarkerGroup } from '@/domain/group/MarkerGroup';
import type { Marker } from '@/domain/marker/Marker';
import type { Coordinate } from '@/shared/game/Coordinate';

import { markerIcon } from '@/domain/marker/MarkerIconSet';
import { isRecord } from '@/shared/isRecord';

// Accept only well-formed folders; heal each field so a hand-edited payload can't break
// the panel. A folder with no usable id is dropped rather than given a random one (a
// board written by an older build still points at the old id, so a fresh id would just
// orphan its markers).
export function sanitizeGroup(value: unknown): MarkerGroup | null {
  if (!isRecord(value)) {
    return null;
  }
  if (typeof value.id !== 'string' || value.id.length === 0) {
    return null;
  }

  return {
    color: typeof value.color === 'string' ? value.color : null,
    hidden: typeof value.hidden === 'boolean' ? value.hidden : false,
    id: value.id,
    // Absent in a folder written before folders held their own sequence; the store
    // fills it in from the markers that named the folder (see LegacyGroupLink).
    markerIds: Array.isArray(value.markerIds)
      ? value.markerIds.filter((id): id is string => typeof id === 'string')
      : [],
    name: typeof value.name === 'string' ? value.name : '',
  };
}

// Accept only well-formed markers; heal a missing/unknown icon or field so a
// hand-edited payload can't break the map layer. A folder reference is kept only when
// it's a string; anything else (or absent) reads as "no folder".
export function sanitizeMarker(value: unknown): Marker | null {
  if (!isRecord(value)) {
    return null;
  }
  const position = value.position;
  if (!isCoordinate(position)) {
    return null;
  }
  const marker: Marker = {
    color: typeof value.color === 'string' ? value.color : '#3b82f6',
    icon: markerIcon(typeof value.icon === 'string' ? value.icon : '').key,
    id: typeof value.id === 'string' ? value.id : `m-${Math.random().toString(36).slice(2)}`,
    label: typeof value.label === 'string' ? value.label : '',
    position: [position[0], position[1]],
  };
  if (typeof value.groupId === 'string') {
    marker.groupId = value.groupId;
  }

  return marker;
}

function isCoordinate(value: unknown): value is Coordinate {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'number' &&
    typeof value[1] === 'number'
  );
}
