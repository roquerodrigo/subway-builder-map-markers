import type { MarkerGroup } from '@/domain/group/MarkerGroup';
import type { Marker } from '@/domain/marker/Marker';

import { markerIcon } from '@/domain/marker/MarkerIconSet';

// Accept only well-formed folders; heal each field so a hand-edited payload can't break
// the panel. A folder with no usable id is dropped rather than given a random one (a
// board written by an older build still points at the old id, so a fresh id would just
// orphan its markers).
export function sanitizeGroup(value: unknown): MarkerGroup | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const candidate = value as Partial<MarkerGroup>;
  if (typeof candidate.id !== 'string' || candidate.id.length === 0) {
    return null;
  }

  return {
    color: typeof candidate.color === 'string' ? candidate.color : null,
    hidden: typeof candidate.hidden === 'boolean' ? candidate.hidden : false,
    id: candidate.id,
    // Absent in a folder written before folders held their own sequence; the store
    // fills it in from the markers that named the folder (see LegacyGroupLink).
    markerIds: Array.isArray(candidate.markerIds)
      ? candidate.markerIds.filter((id): id is string => typeof id === 'string')
      : [],
    name: typeof candidate.name === 'string' ? candidate.name : '',
  };
}

// Accept only well-formed markers; heal a missing/unknown icon or field so a
// hand-edited payload can't break the map layer. A folder reference is kept only when
// it's a string; anything else (or absent) reads as "no folder".
export function sanitizeMarker(value: unknown): Marker | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const candidate = value as Partial<Marker>;
  const position = candidate.position;
  if (
    !Array.isArray(position) ||
    position.length !== 2 ||
    typeof position[0] !== 'number' ||
    typeof position[1] !== 'number'
  ) {
    return null;
  }
  const marker: Marker = {
    color: typeof candidate.color === 'string' ? candidate.color : '#3b82f6',
    icon: markerIcon(typeof candidate.icon === 'string' ? candidate.icon : '').key,
    id:
      typeof candidate.id === 'string' ? candidate.id : `m-${Math.random().toString(36).slice(2)}`,
    label: typeof candidate.label === 'string' ? candidate.label : '',
    position: [position[0], position[1]],
  };
  if (typeof candidate.groupId === 'string') {
    marker.groupId = candidate.groupId;
  }

  return marker;
}
