import type { MarkerGroup } from '@/domain/group/MarkerGroup'
import type { Marker } from '@/domain/marker/Marker'

import { sanitizeGroup, sanitizeMarker } from '@/domain/backup/BoardSanitizer'
import { withSequencesFromLegacy } from '@/domain/group/LegacyGroupLink'

export const BOARD_BACKUP_FORMAT = 'subway-builder-map-markers'
export const BOARD_BACKUP_VERSION = 1

export interface Board {
  groups: MarkerGroup[]
  markers: Marker[]
}

export interface BoardBackup extends Board {
  city: null | string
  exportedAt: string
  format: typeof BOARD_BACKUP_FORMAT
  version: typeof BOARD_BACKUP_VERSION
}

export type BoardBackupReading = RejectedBoardBackup | UsableBoardBackup

export interface RejectedBoardBackup {
  ok: false
  reason: string
}

export interface UsableBoardBackup {
  board: Board
  ok: true
}

// Dated by the player's calendar, not UTC: an evening export is named after that day.
export function boardBackupFileName(city: null | string, exportedAt: Date): string {
  const day = [
    exportedAt.getFullYear(),
    String(exportedAt.getMonth() + 1).padStart(2, '0'),
    String(exportedAt.getDate()).padStart(2, '0'),
  ].join('-')

  return city ? `map-markers-${city}-${day}.json` : `map-markers-${day}.json`
}

export function boardBackupOf(board: Board, city: null | string, exportedAt: Date): BoardBackup {
  return {
    city,
    exportedAt: exportedAt.toISOString(),
    format: BOARD_BACKUP_FORMAT,
    groups: board.groups.map((group) => ({ ...group, markerIds: [...group.markerIds] })),
    markers: board.markers.map(withoutLegacyGroup),
    version: BOARD_BACKUP_VERSION,
  }
}

// Imported markers join the board as copies: fresh ids keep them from colliding with
// markers already there, and folders follow their markers to the new ids.
export function copyOfBoard(board: Board, nextId: () => string): Board {
  const newIds = new Map(board.markers.map((marker) => [marker.id, nextId()]))

  return {
    groups: board.groups.map((group) => ({
      ...group,
      id: nextId(),
      markerIds: group.markerIds.map((id) => newIds.get(id)).filter((id) => id !== undefined),
    })),
    markers: board.markers.map((marker) => ({ ...marker, id: newIds.get(marker.id) as string })),
  }
}

// Also reads a board copied straight out of the mod's storage (`{ version, markers }`),
// and a board whose folders predate their own marker sequences.
export function readBoardBackup(raw: unknown): BoardBackupReading {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, reason: 'This file is not a Map Markers export.' }
  }
  const candidate = raw as Partial<Record<keyof BoardBackup, unknown>>
  if (candidate.format !== undefined && candidate.format !== BOARD_BACKUP_FORMAT) {
    return { ok: false, reason: 'This file is not a Map Markers export.' }
  }
  if (typeof candidate.version === 'number' && candidate.version > BOARD_BACKUP_VERSION) {
    return { ok: false, reason: 'This file was exported by a newer version of Map Markers.' }
  }
  if (!Array.isArray(candidate.markers)) {
    return { ok: false, reason: 'This file is not a Map Markers export.' }
  }
  const markers = candidate.markers.map(sanitizeMarker).filter((marker) => marker !== null)
  if (markers.length === 0) {
    return { ok: false, reason: 'This file has no markers.' }
  }
  const sanitizedGroups = Array.isArray(candidate.groups) ?
      candidate.groups.map(sanitizeGroup).filter((group) => group !== null) :
      []
  const known = new Set(markers.map((marker) => marker.id))
  const groups = withSequencesFromLegacy(sanitizedGroups, markers)
    .map((group) => ({ ...group, markerIds: [...new Set(group.markerIds)].filter((id) => known.has(id)) }))

  return { board: { groups, markers: markers.map(withoutLegacyGroup) }, ok: true }
}

function withoutLegacyGroup({ color, icon, id, label, position }: Marker): Marker {
  return { color, icon, id, label, position: [position[0], position[1]] }
}
