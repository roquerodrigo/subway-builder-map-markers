import type { MarkerStore } from '@/application/MarkerStore';
import type { MarkerGroup } from '@/domain/group/MarkerGroup';
import type { Marker } from '@/domain/marker/Marker';
import type { MapMarkersController } from '@/infrastructure/map/MapMarkersController';
import type { BoardDrag } from '@/presentation/hooks/useBoardOrdering';

import { groupsHolding, partitionByGroup } from '@/domain/group/GroupPartition';
import { Fragment, h } from '@/infrastructure/ui/react';
import {
  cardDragFor,
  groupDragFor,
  UNGROUPED_DROP_ID,
  ungroupedDropFor,
} from '@/presentation/BoardDropTargets';
import { FolderView } from '@/presentation/components/FolderView';
import { GroupRow } from '@/presentation/components/GroupRow';
import { MarkerCard } from '@/presentation/components/MarkerCard';

const UNGROUPED_DROP_STYLE = {
  borderRadius: '0.5rem',
  boxShadow: 'inset 0 0 0 1px #3b82f6',
};

export interface BoardListProps extends BoardProps {
  openFolder: MarkerGroup | null;
}

interface BoardMarkerCardProps extends BoardProps {
  marker: Marker;
  withFolders: boolean;
}

interface BoardProps {
  controller: MapMarkersController;
  drag: BoardDrag;
  groups: MarkerGroup[];
  markers: Marker[];
  onOpenFolder: (folderId: null | string) => void;
  selectedId: null | string;
  store: MarkerStore;
}

// What the markers tab lists: the open folder, or the folders and loose markers.
export function BoardList({ openFolder, ...board }: BoardListProps): JSX.Element {
  const { groups, markers } = board;
  if (openFolder) {
    return (
      <OpenFolder
        {...board}
        folder={openFolder}
      />
    );
  }
  if (markers.length === 0 && groups.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-1 text-center text-muted-foreground">
        <div className="text-sm font-medium">No markers yet</div>
        <div className="text-xs">Use “Add marker” to place your first one.</div>
      </div>
    );
  }
  if (groups.length === 0) {
    return (
      <Fragment>
        {markers.map((marker) => (
          <BoardMarkerCard
            {...board}
            key={marker.id}
            marker={marker}
            withFolders={false}
          />
        ))}
      </Fragment>
    );
  }

  return <FolderList {...board} />;
}

function BoardMarkerCard({
  controller,
  drag,
  groups,
  marker,
  onOpenFolder,
  selectedId,
  store,
  withFolders,
}: BoardMarkerCardProps): JSX.Element {
  return (
    <MarkerCard
      drag={cardDragFor(drag, store, marker.id, null)}
      groups={withFolders ? groups : undefined}
      marker={marker}
      memberships={withFolders ? groupsHolding(marker.id, groups) : undefined}
      onAddToGroup={(groupId) => {
        store.addToGroup(marker.id, groupId);
      }}
      onFocus={() => {
        controller.focus(marker.id);
      }}
      onOpenGroup={(groupId) => {
        onOpenFolder(groupId);
      }}
      onRemove={() => {
        store.remove(marker.id);
      }}
      onRemoveFromGroup={(groupId) => {
        store.removeFromGroup(marker.id, groupId);
      }}
      onSelect={() => {
        store.select(marker.id);
      }}
      onUpdate={(patch) => {
        store.update(marker.id, patch);
      }}
      selected={marker.id === selectedId}
    />
  );
}

function FolderList(board: BoardProps): JSX.Element {
  const { drag, groups, markers, onOpenFolder, store } = board;
  const dropOutOfFolders = ungroupedDropFor(drag, store);
  const { sections, ungrouped } = partitionByGroup(markers, groups);

  // Empty, this list is only somewhere to drop a marker — so it shows up while one
  // is being dragged and stays out of the way otherwise. A board filed entirely
  // into folders would otherwise carry a permanent empty heading.
  const showUngrouped = ungrouped.length > 0 || drag.dragged?.kind === 'marker';

  return (
    <Fragment>
      {sections.map((section) => (
        <GroupRow
          count={section.markers.length}
          drag={groupDragFor(drag, store, section.group.id)}
          group={section.group}
          key={section.group.id}
          onDelete={() => {
            store.removeGroup(section.group.id);
          }}
          onOpen={() => {
            onOpenFolder(section.group.id);
          }}
          onRename={(name) => {
            store.renameGroup(section.group.id, name);
          }}
          onToggleHidden={() => {
            store.toggleGroupHidden(section.group.id);
          }}
        />
      ))}
      {showUngrouped ? (
        <div
          className="space-y-2"
          onDragLeave={dropOutOfFolders.onDragLeave}
          onDragOver={dropOutOfFolders.onDragOver}
          onDrop={dropOutOfFolders.onDrop}
          style={drag.hint?.id === UNGROUPED_DROP_ID ? UNGROUPED_DROP_STYLE : undefined}
        >
          <div className="px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Ungrouped
          </div>
          {ungrouped.length === 0 ? (
            <p className="px-1 text-xs text-muted-foreground">
              Drop a marker here to take it out of its folder.
            </p>
          ) : (
            ungrouped.map((marker) => (
              <BoardMarkerCard
                {...board}
                key={marker.id}
                marker={marker}
                withFolders
              />
            ))
          )}
        </div>
      ) : null}
    </Fragment>
  );
}

function OpenFolder({
  controller,
  drag,
  folder,
  groups,
  markers,
  onOpenFolder,
  selectedId,
  store,
}: BoardProps & { folder: MarkerGroup }): JSX.Element {
  const held = partitionByGroup(markers, groups).sections.find(
    (section) => section.group.id === folder.id,
  );

  return (
    <FolderView
      cardDrag={(markerId) => cardDragFor(drag, store, markerId, folder.id)}
      group={folder}
      groups={groups}
      markers={held?.markers ?? []}
      memberships={(markerId) => groupsHolding(markerId, groups)}
      onAddToGroup={(markerId, groupId) => {
        store.addToGroup(markerId, groupId);
      }}
      onBack={() => {
        onOpenFolder(null);
      }}
      onDelete={() => {
        store.removeGroup(folder.id);
        onOpenFolder(null);
      }}
      onFocus={(id) => {
        controller.focus(id);
      }}
      onOpenGroup={(groupId) => {
        onOpenFolder(groupId);
      }}
      onRecolor={(color) => {
        store.recolorGroup(folder.id, color);
      }}
      onRemove={(id) => {
        store.remove(id);
      }}
      onRemoveFromGroup={(markerId, groupId) => {
        store.removeFromGroup(markerId, groupId);
      }}
      onRename={(name) => {
        store.renameGroup(folder.id, name);
      }}
      onSelect={(id) => {
        store.select(id);
      }}
      onSortAlongPath={() => {
        store.sortGroupAlongPath(folder.id);
      }}
      onToggleHidden={() => {
        store.toggleGroupHidden(folder.id);
      }}
      onUpdate={(id, patch) => {
        store.update(id, patch);
      }}
      selectedId={selectedId}
    />
  );
}
