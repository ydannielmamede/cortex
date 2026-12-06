import { useRef } from 'react'
import { Dialog } from './Dialog.jsx'

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}) {
  const cancelRef = useRef(null)

  return <Dialog
    open={open}
    title={title}
    initialFocusRef={cancelRef}
    onClose={() => { if (!busy) onCancel() }}
  >
    <div className="confirm-dialog-body">
      <p className="confirm-dialog-message">{message}</p>
      <div className="confirm-dialog-actions">
        <button ref={cancelRef} type="button" className="confirm-dialog-cancel" disabled={busy} onClick={onCancel}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={`confirm-dialog-confirm${danger ? ' danger' : ''}`}
          disabled={busy}
          aria-busy={busy}
          onClick={onConfirm}
        >
          {busy ? 'Aguarde…' : confirmLabel}
        </button>
      </div>
    </div>
  </Dialog>
}
