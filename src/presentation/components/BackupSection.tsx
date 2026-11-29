import type { ChangeEvent } from 'react'

import type { BoardTransfer } from '@/application/BoardTransfer'

import { h, React } from '@/infrastructure/ui/react'

export interface BackupSectionProps {
  transfer: BoardTransfer
}

interface Feedback {
  kind: 'error' | 'success'
  text: string
}

const BUTTON_CLASS = 'flex-1 rounded-md bg-primary/10 px-3 py-1.5 text-xs text-muted-foreground transition hover:bg-primary/20'

export function BackupSection({ transfer }: BackupSectionProps): JSX.Element {
  const [feedback, setFeedback] = React.useState<Feedback | null>(null)
  const fileInput = React.useRef<HTMLInputElement>(null)

  const exportBoard = (): void => {
    const outcome = transfer.exportBoard()
    setFeedback(outcome.ok ?
        { kind: 'success', text: `Exported ${count(outcome.markers, 'marker')} to ${outcome.fileName}.` } :
        { kind: 'error', text: outcome.reason })
  }

  const importFile = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) {
      return
    }
    let contents: string
    try {
      contents = await file.text()
    } catch {
      setFeedback({ kind: 'error', text: 'The file could not be read.' })

      return
    }
    const outcome = transfer.importBoard(contents)
    setFeedback(outcome.ok ?
        {
          kind: 'success',
          text: `Imported ${count(outcome.markers, 'marker')} and ${count(outcome.folders, 'folder')}.`,
        } :
        { kind: 'error', text: outcome.reason })
  }

  return (
    <div className="space-y-2">
      <div>
        <div className="text-sm font-medium">Backup</div>
        <p className="text-xs text-muted-foreground">
          Save the markers to a JSON file, or add the markers of a file to this game.
        </p>
      </div>
      <div className="flex gap-2">
        <button className={BUTTON_CLASS} onClick={exportBoard} type="button">Export markers</button>
        <button className={BUTTON_CLASS} onClick={() => fileInput.current?.click()} type="button">
          Import markers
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
      {feedback ?
          (
            <p className={feedback.kind === 'error' ? 'text-xs text-red-300' : 'text-xs text-muted-foreground'} role="status">
              {feedback.text}
            </p>
          ) :
        null}
    </div>
  )
}

function count(amount: number, noun: string): string {
  return `${amount} ${noun}${amount === 1 ? '' : 's'}`
}
