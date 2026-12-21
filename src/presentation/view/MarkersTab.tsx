import type { ReactNode } from 'react';

import type { MarkerStore } from '@/application/MarkerStore';
import type { SettingsStore } from '@/application/SettingsStore';
import type { MarkerGroup } from '@/domain/group/MarkerGroup';
import type { Marker } from '@/domain/marker/Marker';
import type { MapMarkersController } from '@/infrastructure/map/MapMarkersController';

import { h } from '@/infrastructure/ui/react';
import { VisibilityIcon } from '@/presentation/components/VisibilityIcon';

export interface MarkersTabProps extends PlacementControlsProps {
  children: ReactNode;
  confirmClear: boolean;
  groups: MarkerGroup[];
  markers: Marker[];
  onConfirmClearChange: (confirmClear: boolean) => void;
  onOpenFolder: (folderId: null | string) => void;
  store: MarkerStore;
}

interface ClearBoardButtonProps extends Pick<
  MarkersTabProps,
  'confirmClear' | 'onConfirmClearChange' | 'store'
> {
  markerCount: number;
}

interface PlacementControlsProps {
  controller: MapMarkersController;
  placing: boolean;
  settings: SettingsStore;
  showMarkers: boolean;
}

// The actions on the whole board, around the list of its folders and markers.
export function MarkersTab({
  children,
  confirmClear,
  controller,
  groups,
  markers,
  onConfirmClearChange,
  onOpenFolder,
  placing,
  settings,
  showMarkers,
  store,
}: MarkersTabProps): JSX.Element {
  return (
    <div className="mt-3 flex min-h-0 flex-1 flex-col">
      <PlacementControls
        controller={controller}
        placing={placing}
        settings={settings}
        showMarkers={showMarkers}
      />

      <p className="mt-2 text-xs text-muted-foreground">{hintFor(placing, showMarkers)}</p>

      {markers.length > 0 || groups.length > 0 ? (
        <button
          className="mt-2 w-full rounded-md border border-dashed border-border py-1.5 text-xs text-muted-foreground transition hover:bg-primary/10"
          // Straight into the new folder: it is empty, and everything
          // you would do next — name it, colour it, put markers on its
          // line — is in there.
          onClick={() => {
            onOpenFolder(store.addGroup(`Folder ${groups.length + 1}`).id);
          }}
          type="button"
        >
          + New folder
        </button>
      ) : null}

      <div className="mt-3 min-h-0 flex-1 space-y-2 overflow-auto">{children}</div>

      {markers.length > 0 ? (
        <ClearBoardButton
          confirmClear={confirmClear}
          markerCount={markers.length}
          onConfirmClearChange={onConfirmClearChange}
          store={store}
        />
      ) : null}
    </div>
  );
}

function ClearBoardButton({
  confirmClear,
  markerCount,
  onConfirmClearChange,
  store,
}: ClearBoardButtonProps): JSX.Element {
  const clearAll = (): void => {
    if (!confirmClear) {
      onConfirmClearChange(true);

      return;
    }
    store.clear();
    onConfirmClearChange(false);
  };

  return (
    <div className="mt-3 flex justify-end border-t border-border pt-3">
      <button
        className={`rounded-md px-3 py-1.5 text-xs ${
          confirmClear
            ? 'bg-red-500/25 text-red-300'
            : 'bg-primary/10 text-muted-foreground hover:bg-primary/20'
        }`}
        onBlur={() => {
          onConfirmClearChange(false);
        }}
        onClick={clearAll}
        type="button"
      >
        {confirmClear ? 'Confirm removal?' : `Remove all (${markerCount})`}
      </button>
    </div>
  );
}

function hintFor(placing: boolean, showMarkers: boolean): string {
  if (placing) {
    return 'Click anywhere on the map to drop the marker.';
  }

  return showMarkers ? 'Drag a marker on the map to move it.' : 'Markers are hidden on the map.';
}

function PlacementControls({
  controller,
  placing,
  settings,
  showMarkers,
}: PlacementControlsProps): JSX.Element {
  return (
    <div className="flex gap-2">
      <button
        className={`min-w-0 flex-1 rounded-md py-2 text-sm font-semibold transition ${
          placing
            ? 'bg-amber-500/20 text-amber-300 cursor-pointer hover:bg-amber-500/30'
            : 'bg-primary text-primary-foreground cursor-pointer hover:opacity-90'
        }`}
        onClick={() => {
          controller.togglePlacement();
        }}
        type="button"
      >
        {placing ? 'Click the map to place it (cancel)' : 'Add marker'}
      </button>
      <button
        aria-label={showMarkers ? 'Hide markers' : 'Show markers'}
        aria-pressed={!showMarkers}
        className={`flex w-10 shrink-0 cursor-pointer items-center justify-center rounded-md transition ${
          showMarkers
            ? 'bg-primary/10 text-muted-foreground hover:bg-primary/20'
            : 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
        }`}
        onClick={() => {
          settings.update({ showMarkers: !showMarkers });
        }}
        title={showMarkers ? 'Hide every marker on the map' : 'Show the markers on the map'}
        type="button"
      >
        <VisibilityIcon hidden={!showMarkers} />
      </button>
    </div>
  );
}
