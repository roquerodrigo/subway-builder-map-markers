import type { Mock } from 'vitest';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type {
  BoardExportOutcome,
  BoardImportOutcome,
  BoardTransfer,
} from '@/application/BoardTransfer';

import { h } from '@/infrastructure/ui/react';
import { BackupSection } from '@/presentation/components/BackupSection';

const NOTHING_IMPORTED: BoardImportOutcome = {
  folders: 0,
  markers: 0,
  ok: true,
};

interface TransferDouble {
  boardSize: Mock<() => number>;
  exportBoard: Mock<() => BoardExportOutcome>;
  importBoard: Mock<(contents: string) => BoardImportOutcome>;
}

function chooseFile(file: File): void {
  fireEvent.change(screen.getByLabelText('Markers file to import'), { target: { files: [file] } });
}

function renderSection(
  exported: BoardExportOutcome,
  imported: BoardImportOutcome = NOTHING_IMPORTED,
  boardSize = 0,
): TransferDouble {
  const transfer = {
    boardSize: vi.fn(() => boardSize),
    exportBoard: vi.fn(() => exported),
    importBoard: vi.fn<(contents: string) => BoardImportOutcome>(() => imported),
  };
  render(<BackupSection transfer={transfer as unknown as BoardTransfer} />);

  return transfer;
}

describe('BackupSection', () => {
  it('says where the markers were exported to', () => {
    renderSection({
      fileName: 'map-markers-RMSP-2026-11-29.json',
      markers: 12,
      ok: true,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Export markers' }));
    expect(screen.getByRole('status').textContent).toBe(
      'Exported 12 markers to map-markers-RMSP-2026-11-29.json.',
    );
  });

  it('says why nothing was exported', () => {
    renderSection({
      ok: false,
      reason: 'There are no markers to export.',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Export markers' }));
    expect(screen.getByRole('status').textContent).toBe('There are no markers to export.');
  });

  it('opens the file picker from the import button', () => {
    renderSection({
      ok: false,
      reason: '',
    });
    const input = screen.getByLabelText<HTMLInputElement>('Markers file to import');
    const click = vi.spyOn(input, 'click').mockImplementation(() => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Import markers' }));
    expect(click).toHaveBeenCalledOnce();
    expect(input.accept).toBe('application/json,.json');
  });

  it('asks before replacing the markers already on the board', () => {
    renderSection(
      {
        ok: false,
        reason: '',
      },
      undefined,
      3,
    );
    const input = screen.getByLabelText<HTMLInputElement>('Markers file to import');
    const click = vi.spyOn(input, 'click').mockImplementation(() => undefined);

    fireEvent.click(screen.getByRole('button', { name: 'Import markers' }));
    expect(click).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Replace 3 markers?' }));

    expect(click).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Import markers' })).toBeTruthy();
  });

  it('drops the replace question when the button loses focus', () => {
    renderSection(
      {
        ok: false,
        reason: '',
      },
      undefined,
      1,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Import markers' }));
    fireEvent.blur(screen.getByRole('button', { name: 'Replace 1 marker?' }));
    expect(screen.getByRole('button', { name: 'Import markers' })).toBeTruthy();
  });

  it('imports the chosen file and says what it brought in', async () => {
    const transfer = renderSection(
      {
        ok: false,
        reason: '',
      },
      {
        folders: 1,
        markers: 1,
        ok: true,
      },
    );
    chooseFile(new File(['{"markers":[]}'], 'markers.json', { type: 'application/json' }));
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('Imported 1 marker and 1 folder.');
    });
    expect(transfer.importBoard).toHaveBeenCalledWith('{"markers":[]}');
  });

  it('says why a file was not imported', async () => {
    renderSection(
      {
        ok: false,
        reason: '',
      },
      {
        ok: false,
        reason: 'This file has no markers.',
      },
    );
    chooseFile(new File(['{}'], 'markers.json'));
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('This file has no markers.');
    });
  });

  it('says so when the file cannot be read', async () => {
    const transfer = renderSection({
      ok: false,
      reason: '',
    });
    const file = new File([''], 'markers.json');
    vi.spyOn(file, 'text').mockRejectedValue(new Error('gone'));
    chooseFile(file);
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('The file could not be read.');
    });
    expect(transfer.importBoard).not.toHaveBeenCalled();
  });

  it('does nothing when the picker is closed without a file', () => {
    const transfer = renderSection({
      ok: false,
      reason: '',
    });
    fireEvent.change(screen.getByLabelText('Markers file to import'), { target: { files: [] } });
    expect(transfer.importBoard).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).toBeNull();
  });
});
