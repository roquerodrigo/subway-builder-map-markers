import type { PanelTab } from '@/presentation/components/TabBar';
import type { PanelDependencies } from '@/presentation/PanelDependencies';

import { ensurePanelOnScreen } from '@/infrastructure/ui/PanelViewport';
import { h, React } from '@/infrastructure/ui/react';
import { TabBar } from '@/presentation/components/TabBar';
import { useBoardOrdering } from '@/presentation/hooks/useBoardOrdering';
import { useMarkers, usePlacement } from '@/presentation/hooks/useMarkers';
import { useOpenFolder } from '@/presentation/hooks/useOpenFolder';
import { useSettings } from '@/presentation/hooks/useSettings';
import { BoardList } from '@/presentation/view/BoardList';
import { MarkersTab } from '@/presentation/view/MarkersTab';
import { SettingsTab } from '@/presentation/view/SettingsTab';

// The panel content. Two tabs: the marker list (add/edit/remove markers, organize them
// into folders, hide a folder at a time — all wired to the shared MarkerStore) and the
// global display settings (the SettingsStore). Both stores are observed by the map
// layers, so the panel and the map never drift.
export function createMarkersPanel(dependencies: PanelDependencies): () => JSX.Element {
  const { controller, settings, store, transfer } = dependencies;

  return function MarkersPanel(): JSX.Element {
    const { groups, markers, selectedId } = useMarkers(store);
    const placing = usePlacement(controller);
    const { showMarkers } = useSettings(settings);
    const drag = useBoardOrdering();
    const [tab, setTab] = React.useState<PanelTab>('markers');
    const [confirmClear, setConfirmClear] = React.useState(false);
    const rootRef = React.useRef<HTMLDivElement>(null);

    // On open, make sure the game didn't restore the window off-screen (a stale
    // saved position can leave it unreachable). Runs before paint, so it never
    // flashes off-screen.
    React.useLayoutEffect(() => {
      ensurePanelOnScreen(rootRef.current);
    }, []);

    // Markers are only live while the panel is open: on mount they become
    // draggable/clickable and fully opaque, and on unmount (panel closed) they drop
    // back to a passive, faded overlay. Closing also cancels any pending map-click
    // placement + crosshair cursor and clears the selection, so no badge is left
    // highlighted on the map.
    React.useEffect(() => {
      controller.setPanelOpen(true);

      return () => {
        controller.setPanelOpen(false);
        controller.cancelPlacement();
        store.select(null);
      };
    }, []);

    const { openFolder, setOpenFolderId } = useOpenFolder(controller, groups, selectedId);

    const switchTab = (next: PanelTab): void => {
      if (next !== 'markers') {
        controller.cancelPlacement(); // its cancel affordance lives on the markers tab
      }
      setTab(next);
    };

    return (
      <div
        className="flex h-full flex-col text-sm"
        ref={rootRef}
      >
        <TabBar
          onSelect={switchTab}
          tab={tab}
        />

        {tab === 'settings' ? (
          <div className="mt-3 min-h-0 flex-1 overflow-auto">
            <SettingsTab
              settings={settings}
              transfer={transfer}
            />
          </div>
        ) : (
          <MarkersTab
            confirmClear={confirmClear}
            controller={controller}
            groups={groups}
            markers={markers}
            onConfirmClearChange={setConfirmClear}
            onOpenFolder={setOpenFolderId}
            placing={placing}
            settings={settings}
            showMarkers={showMarkers}
            store={store}
          >
            <BoardList
              controller={controller}
              drag={drag}
              groups={groups}
              markers={markers}
              onOpenFolder={setOpenFolderId}
              openFolder={openFolder}
              selectedId={selectedId}
              store={store}
            />
          </MarkersTab>
        )}
      </div>
    );
  };
}
