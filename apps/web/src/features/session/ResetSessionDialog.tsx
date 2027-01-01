import { useState } from 'react'
import { ModalDialog } from '../../components/ModalDialog'
import { ApiError, describeApiError } from '../../lib/api'
import { useSession } from './SessionContext'

export function ResetSessionDialog({
  open,
  onClose,
  onResetComplete,
}: {
  open: boolean
  onClose: () => void
  onResetComplete?: () => void
}) {
  const { resetCurrentSession, resetting } = useSession()
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  async function confirmReset() {
    setErrorMessage(null)
    try {
      await resetCurrentSession()
      onClose()
      onResetComplete?.()
    } catch (err) {
      if (err instanceof ApiError && err.isUncertain()) {
        onClose()
        return
      }
      setErrorMessage(describeApiError(err))
    }
  }

  return (
    <ModalDialog
      open={open}
      role="alertdialog"
      title="Reset demo session"
      closeOnBackdrop={false}
      onClose={() => {
        if (!resetting) {
          setErrorMessage(null)
          onClose()
        }
      }}
    >
      <div className="stack-md">
        <p className="text-pretty">
          Resetting this session deletes all incidents, allocations, and event history in your
          browser session, restores all disabled links in the overlay, resets simulated time to 0s,
          and increments topology revision.
        </p>
        <p className="text-pretty">
          Your seed stays the same, and other users or browser sessions are unaffected.
        </p>
        {errorMessage && (
          <div className="state-notice state-error" role="alert">
            <p>{errorMessage}</p>
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} disabled={resetting}>
            Keep session
          </button>
          <button
            type="button"
            className="danger-btn"
            onClick={() => void confirmReset()}
            disabled={resetting}
          >
            {resetting ? 'Resetting…' : 'Confirm reset'}
          </button>
        </div>
      </div>
    </ModalDialog>
  )
}
