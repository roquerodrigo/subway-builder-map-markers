import type { DragEvent } from 'react';

import type { MarkerStore } from '@/application/MarkerStore';
import type { GroupRowDrag } from '@/presentation/components/GroupRow';
import type { MarkerCardDrag } from '@/presentation/components/MarkerCard';
import type { BoardDrag } from '@/presentation/hooks/useBoardOrdering';

import { dropSideOf } from '@/presentation/hooks/useBoardOrdering';

// The ungrouped list is a drop target without being an item, so it needs an id of its
// own to hold the hover hint against. It can't collide with a marker or folder id,
// which are generated with a `m-`/`g-` prefix.
export const UNGROUPED_DROP_ID = 'ungrouped';

export interface UngroupedDrop {
  onDragLeave: () => void;
  onDragOver: (event: DragEvent<HTMLElement>) => void;
  onDrop: (event: DragEvent<HTMLElement>) => void;
}

// Dropping a marker on a card puts it in that card's folder, at that place; dropping
// it on a folder appends it; dropping it on the ungrouped list takes it off the
// folder it was dragged out of. A drag moves — the card's own folder chips are what
// put one marker on a second line. A folder dropped on a folder reorders them.
//
// A marker on two lines has a card in each folder, so every drop target is keyed by
// folder *and* marker: without that, hovering one copy would light up the other.
export function cardDragFor(
  drag: BoardDrag,
  store: MarkerStore,
  markerId: string,
  from: null | string,
): MarkerCardDrag {
  const key = `${from ?? ''}:${markerId}`;

  return {
    dragging:
      drag.dragged?.kind === 'marker' &&
      drag.dragged.id === markerId &&
      (drag.dragged.from ?? null) === from,
    hint: drag.dragged?.kind === 'marker' && drag.hint?.id === key ? drag.hint.side : null,
    onDragEnd: drag.end,
    onDragLeave: () => {
      drag.leave(key);
    },
    onDragOver: (event) => {
      if (drag.dragged?.kind !== 'marker' || drag.dragged.id === markerId) {
        return;
      }
      // The card sits inside its folder, which is a drop target of its own: without
      // this the folder would light up as if the marker were about to join it at the
      // end, while the card is offering a place in the middle.
      event.stopPropagation();
      event.preventDefault();
      drag.hover(key, dropSideOf(event));
    },
    onDragStart: (event) => {
      drag.begin(
        {
          from,
          id: markerId,
          kind: 'marker',
        },
        event,
      );
    },
    onDrop: (event) => {
      const dragged = drag.dragged;
      drag.end();
      if (dragged?.kind !== 'marker') {
        return;
      }
      event.stopPropagation();
      event.preventDefault();
      store.moveMarker(
        {
          from: dragged.from ?? null,
          markerId: dragged.id,
          to: from,
        },
        {
          id: markerId,
          side: dropSideOf(event),
        },
      );
    },
  };
}

export function groupDragFor(drag: BoardDrag, store: MarkerStore, groupId: string): GroupRowDrag {
  return {
    dragging: drag.dragged?.kind === 'group' && drag.dragged.id === groupId,
    hint: drag.dragged?.kind === 'group' && drag.hint?.id === groupId ? drag.hint.side : null,
    markerHovering: drag.dragged?.kind === 'marker' && drag.hint?.id === groupId,
    onDragEnd: drag.end,
    onDragOver: (event) => {
      if (!drag.dragged || (drag.dragged.kind === 'group' && drag.dragged.id === groupId)) {
        return;
      }
      event.preventDefault();
      drag.hover(groupId, drag.dragged.kind === 'group' ? dropSideOf(event) : 'after');
    },
    onDragStart: (event) => {
      drag.begin(
        {
          id: groupId,
          kind: 'group',
        },
        event,
      );
    },
    onDrop: (event) => {
      const dragged = drag.dragged;
      drag.end();
      if (!dragged) {
        return;
      }
      event.preventDefault();
      if (dragged.kind === 'group') {
        store.moveGroup(dragged.id, groupId, dropSideOf(event));
      } else {
        store.moveMarker({
          from: dragged.from ?? null,
          markerId: dragged.id,
          to: groupId,
        });
      }
    },
    onLeave: () => {
      drag.leave(groupId);
    },
  };
}

export function ungroupedDropFor(drag: BoardDrag, store: MarkerStore): UngroupedDrop {
  return {
    onDragLeave: () => {
      drag.leave(UNGROUPED_DROP_ID);
    },
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (drag.dragged?.kind !== 'marker') {
        return;
      }
      event.preventDefault();
      drag.hover(UNGROUPED_DROP_ID, 'after');
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      const dragged = drag.dragged;
      drag.end();
      if (dragged?.kind !== 'marker') {
        return;
      }
      event.preventDefault();
      store.moveMarker({
        from: dragged.from ?? null,
        markerId: dragged.id,
        to: null,
      });
    },
  };
}
