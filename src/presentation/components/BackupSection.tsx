import type { ChangeEvent } from 'react';

import type { BoardTransfer } from '@/application/BoardTransfer';

import { h, React } from '@/infrastructure/ui/react';

export interface BackupSectionProps {
  transfer: BoardTransfer;
}

interface Feedback {
  kind: 'error' | 'success';
  text: string;
}

const BUTTON_CLASS = 'flex-1 rounded-md px-3 py-1.5 text-xs transition';
const IDLE_BUTTON_CLASS = `${BUTTON_CLASS} bg-primary/10 text-muted-foreground hover:bg-primary/20`;
const CONFIRM_BUTTON_CLASS = `${BUTTON_CLASS} bg-red-500/25 text-red-300`;

export function BackupSection({ transfer }: BackupSectionProps): JSX.Element {
  const [feedback, setFeedback] = React.useState<Feedback | null>(null);
  const [confirmReplace, setConfirmReplace] = React.useState(0);
  const fileInput = React.useRef<HTMLInputElement>(null);

  const exportBoard = (): void => {
    const outcome = transfer.exportBoard();
    setFeedback(
      outcome.ok
        ? {
            kind: 'success',
            text: `Exported ${count(outcome.markers, 'marker')} to ${outcome.fileName}.`,
          }
        : {
            kind: 'error',
            text: outcome.reason,
          },
    );
  };

  const chooseFile = (): void => {
    const markers = transfer.boardSize();
    if (markers > 0 && confirmReplace === 0) {
      setConfirmReplace(markers);

      return;
    }
    setConfirmReplace(0);
    fileInput.current?.click();
  };

  const importFile = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    let contents: string;
    try {
      contents = await file.text();
    } catch {
      setFeedback({
        kind: 'error',
        text: 'The file could not be read.',
      });

      return;
    }
    const outcome = transfer.importBoard(contents);
    setFeedback(
      outcome.ok
        ? {
            kind: 'success',
            text: `Imported ${count(outcome.markers, 'marker')} and ${count(outcome.folders, 'folder')}.`,
          }
        : {
            kind: 'error',
            text: outcome.reason,
          },
    );
  };

  return (
    <div className="space-y-2">
      <div>
        <div className="text-sm font-medium">Backup</div>
        <p className="text-xs text-muted-foreground">
          Save the markers to a JSON file, or replace this game's markers with a file's.
        </p>
      </div>
      <div className="flex gap-2">
        <button
          className={IDLE_BUTTON_CLASS}
          onClick={exportBoard}
          type="button"
        >
          Export markers
        </button>
        <button
          className={confirmReplace > 0 ? CONFIRM_BUTTON_CLASS : IDLE_BUTTON_CLASS}
          onBlur={() => {
            setConfirmReplace(0);
          }}
          onClick={chooseFile}
          type="button"
        >
          {confirmReplace > 0 ? `Replace ${count(confirmReplace, 'marker')}?` : 'Import markers'}
        </button>
      </div>
      <input
        accept="application/json,.json"
        aria-label="Markers file to import"
        onChange={(event) => void importFile(event)}
        ref={fileInput}
        style={{ display: 'none' }}
        type="file"
      />
      {feedback ? <FeedbackMessage feedback={feedback} /> : null}
    </div>
  );
}

function count(amount: number, noun: string): string {
  return `${amount} ${noun}${amount === 1 ? '' : 's'}`;
}

function FeedbackMessage({ feedback }: { feedback: Feedback }): JSX.Element {
  return (
    <p
      className={
        feedback.kind === 'error' ? 'text-xs text-red-300' : 'text-xs text-muted-foreground'
      }
    >
      <output>{feedback.text}</output>
    </p>
  );
}
