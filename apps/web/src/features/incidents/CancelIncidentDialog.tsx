import { ModalDialog } from '../../components/ModalDialog'
import { cancelConfirmationMessage } from './studioModel'

export function CancelIncidentDialog({
  open,
  activeUnits,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean
  activeUnits: number
  busy: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <ModalDialog
      open={open}
      role="alertdialog"
      title="Cancel incident"
      closeOnBackdrop={false}
      closeOnEscape={!busy}
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      <div className="stack-md">
        <p className="text-pretty">{cancelConfirmationMessage(activeUnits)}</p>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
            Keep incident
          </button>
          <button type="button" className="danger-btn" onClick={onConfirm} disabled={busy}>
            {busy ? 'Cancelling…' : 'Confirm cancellation'}
          </button>
        </div>
      </div>
    </ModalDialog>
  )
}
