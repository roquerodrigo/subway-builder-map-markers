import type { MarkerStore } from '@/application/MarkerStore';

import { boardBackupFileName, boardBackupOf, readBoardBackup } from '@/domain/backup/BoardBackup';

export type BoardExportOutcome =
  { fileName: string; markers: number; ok: true } | { ok: false; reason: string };

export type BoardImportOutcome =
  { folders: number; markers: number; ok: true } | { ok: false; reason: string };

export type SaveTextFile = (fileName: string, contents: string) => void;

// Moves the current board in and out of a JSON file. Exporting writes the markers and
// folders as they are; importing replaces the current board with the file's.
export class BoardTransfer {
  constructor(
    private readonly store: MarkerStore,
    private readonly cityCode: () => null | string,
    private readonly saveFile: SaveTextFile,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  boardSize(): number {
    return this.store.all().length;
  }

  exportBoard(): BoardExportOutcome {
    const markers = this.store.all();
    if (markers.length === 0) {
      return {
        ok: false,
        reason: 'There are no markers to export.',
      };
    }
    const exportedAt = this.clock();
    const city = this.cityCode();
    const backup = boardBackupOf(
      {
        groups: this.store.groups(),
        markers,
      },
      city,
      exportedAt,
    );
    const fileName = boardBackupFileName(city, exportedAt);
    this.saveFile(fileName, `${JSON.stringify(backup, null, 2)}\n`);

    return {
      fileName,
      markers: markers.length,
      ok: true,
    };
  }

  importBoard(contents: string): BoardImportOutcome {
    let raw: unknown;
    try {
      raw = JSON.parse(contents);
    } catch {
      return {
        ok: false,
        reason: 'This file is not valid JSON.',
      };
    }
    const reading = readBoardBackup(raw);
    if (!reading.ok) {
      return reading;
    }
    this.store.replaceBoard(reading.board);

    return {
      folders: reading.board.groups.length,
      markers: reading.board.markers.length,
      ok: true,
    };
  }
}
