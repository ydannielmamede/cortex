import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport.js'
import { usePresence } from '../../motion.js'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

function getFocusableElements(container) {
  if (!container) return []
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (element) => element.offsetParent !== null || element.getClientRects().length > 0,
  )
}

export function Dialog({
  title,
  subtitle,
  onClose,
  onSaveShortcut,
  initialFocusRef,
  children,
  open,
  presentation = 'modal',
  mobile = false,
  className = '',
}) {
  const titleId = useId()
  const closeRef = useRef(null)
  const backdropRef = useRef(null)
  const panelRef = useRef(null)
  const previousFocusRef = useRef(null)
  const onCloseRef = useRef(onClose)
  const onSaveShortcutRef = useRef(onSaveShortcut)
  const isMobileViewport = useIsMobileViewport()
  const isMobileSheet = mobile || isMobileViewport
  const { mounted, phase, willChangeStyle } = usePresence(open)
  onCloseRef.current = onClose
  onSaveShortcutRef.current = onSaveShortcut

  useEffect(() => {
    if (!mounted) return undefined
    const currentCount = Number(document.body.dataset.modalCount || '0')
    document.body.dataset.modalCount = String(currentCount + 1)
    if (currentCount === 0) {
      document.body.dataset.prevOverflow = document.body.style.overflow || ''
      document.body.style.overflow = 'hidden'
    }
    return () => {
      const nextCount = Math.max(0, Number(document.body.dataset.modalCount || '1') - 1)
      document.body.dataset.modalCount = String(nextCount)
      if (nextCount === 0) {
        document.body.style.overflow = document.body.dataset.prevOverflow || ''
        delete document.body.dataset.prevOverflow
        delete document.body.dataset.modalCount
      }
    }
  }, [mounted])

  useEffect(() => {
    if (!open || !mounted) return undefined
    const focusTarget = () => {
      const target = initialFocusRef?.current || closeRef.current
      if (target && typeof target.focus === 'function') {
        target.focus()
      }
    }
    focusTarget()
    const rafId = window.requestAnimationFrame(focusTarget)
    return () => window.cancelAnimationFrame(rafId)
  }, [initialFocusRef, mounted, open])

  useEffect(() => {
    if (!open) return undefined
    previousFocusRef.current = document.activeElement

    function handleKeyboardShortcut(event) {
      const backdrops = document.querySelectorAll('.task-modal-backdrop')
      if (backdrops[backdrops.length - 1] !== backdropRef.current) return
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
      } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && onSaveShortcutRef.current) {
        event.preventDefault()
        onSaveShortcutRef.current()
      } else if (event.key === 'Tab') {
        const focusable = getFocusableElements(panelRef.current)
        if (!focusable.length) {
          event.preventDefault()
          return
        }
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && (document.activeElement === first || !panelRef.current?.contains(document.activeElement))) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && (document.activeElement === last || !panelRef.current?.contains(document.activeElement))) {
          event.preventDefault()
          first.focus()
        }
      }
    }

    window.addEventListener('keydown', handleKeyboardShortcut)
    return () => {
      window.removeEventListener('keydown', handleKeyboardShortcut)
      const previous = previousFocusRef.current
      previousFocusRef.current = null
      if (previous?.isConnected && typeof previous.focus === 'function') {
        requestAnimationFrame(() => {
          const active = document.activeElement
          if (!active || active === document.body || panelRef.current?.contains(active)) {
            previous.focus()
          }
        })
      }
    }
  }, [open])

  const panelKind = isMobileSheet
    ? 'sheet'
    : presentation === 'drawer'
      ? 'drawer'
      : 'modal'

  if (!mounted) return null

  return createPortal(<div
    ref={backdropRef}
    className={`task-modal-backdrop${presentation === 'drawer' ? ' task-editor-backdrop' : ''} is-${phase}`}
    style={willChangeStyle ? { willChange: 'opacity' } : undefined}
    onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}
  >
    <section
      ref={panelRef}
      className={`task-modal${presentation === 'drawer' ? ' task-editor-panel' : ''} dialog-surface-${panelKind} is-${phase}${className ? ` ${className}` : ''}`}
      style={willChangeStyle}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="task-modal-header">
        <div className="task-modal-heading">
          <h2 id={titleId} aria-label={typeof title === 'string' ? undefined : 'Título da tarefa'}>{title}</h2>
          {subtitle && <div className="task-modal-subtitle">{subtitle}</div>}
        </div>
        <button ref={closeRef} type="button" className="task-modal-close" onClick={onClose} aria-label="Fechar janela">×</button>
      </div>
      {children}
    </section>
  </div>, document.body)
}
