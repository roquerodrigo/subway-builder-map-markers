import type { MarkerGroup } from '@/domain/group/MarkerGroup';
import type { MapMarkersController } from '@/infrastructure/map/MapMarkersController';

import { React } from '@/infrastructure/ui/react';

export interface OpenFolderState {
  openFolder: MarkerGroup | null;
  setOpenFolderId: (folderId: null | string) => void;
}

// Which folder the panel is showing, if any. A folder is a line with dozens of
// stops, so opening one replaces the list instead of unfolding inside it.
export function useOpenFolder(
  controller: MapMarkersController,
  groups: MarkerGroup[],
  selectedId: null | string,
): OpenFolderState {
  const [openFolderId, setOpenFolderId] = React.useState<null | string>(null);
  const openFolder = groups.find((group) => group.id === openFolderId) ?? null;
  const shownFolderId = openFolder?.id ?? null;
  React.useEffect(() => {
    // A marker placed while a folder is open belongs to it — the map side needs to
    // know, since that is where placement lands.
    controller.setOpenFolder(shownFolderId);
  }, [controller, shownFolderId]);

  const latestGroupsRef = React.useRef(groups);
  React.useEffect(() => {
    latestGroupsRef.current = groups;
  }, [groups]);

  // Selection often starts on the map (clicking a badge). Follow it into whichever
  // folder holds that marker, so the card it scrolls to is actually on screen. Keyed
  // on the selection alone: re-running it whenever the folders change would drag the
  // panel back to the selected marker while the player is somewhere else.
  React.useEffect(() => {
    if (!selectedId) {
      return;
    }
    const holder = latestGroupsRef.current.find((group) => group.markerIds.includes(selectedId));
    setOpenFolderId(holder?.id ?? null);
  }, [selectedId]);

  return {
    openFolder,
    setOpenFolderId,
  };
}
