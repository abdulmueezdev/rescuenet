import { type ReactNode, useEffect, useId, useRef } from 'react'

export function ModalDialog({
  open,
  title,
  role = 'dialog',
  closeOnBackdrop = true,
  closeOnEscape = closeOnBackdrop,
  onClose,
  children,
}: {
  open: boolean
  title: string
  role?: 'dialog' | 'alertdialog'
  closeOnBackdrop?: boolean
  closeOnEscape?: boolean
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const triggerRef = useRef<HTMLElement | null>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      triggerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      className="modal-dialog"
      role={role}
      aria-labelledby={titleId}
      onClose={() => {
        onClose()
        triggerRef.current?.focus()
      }}
      onCancel={(event) => {
        if (!closeOnEscape) {
          event.preventDefault()
          return
        }
        onClose()
      }}
      onClick={(event) => {
        if (closeOnBackdrop && event.target === ref.current) {
          onClose()
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && closeOnEscape) {
          onClose()
        }
      }}
    >
      <div className="modal-head">
        <h2 id={titleId}>{title}</h2>
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label={`Close ${title}`}
        >
          Close
        </button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  )
}
