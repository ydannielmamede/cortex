import { useEffect } from 'react'

export function useMenuKeyboard({ open, menuRef, triggerRef, onClose }) {
  useEffect(() => {
    if (!open) return undefined
    const container = menuRef.current
    const frame = requestAnimationFrame(() => {
      const firstItem = container?.querySelector('[role="menuitem"]:not(:disabled)')
      firstItem?.focus()
    })

    function handleEvent(event) {
      if (event.type === 'pointerdown' && !menuRef.current?.contains(event.target)) {
        onClose()
        return
      }
      if (event.type !== 'keydown') return
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        triggerRef.current?.focus()
        return
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
        const items = Array.from(menuRef.current?.querySelectorAll('[role="menuitem"]:not(:disabled)') || [])
        if (!items.length) return
        event.preventDefault()
        const currentIndex = items.indexOf(document.activeElement)
        let nextIndex = 0
        if (event.key === 'ArrowDown') nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length
        else if (event.key === 'ArrowUp') nextIndex = currentIndex < 0 ? items.length - 1 : (currentIndex - 1 + items.length) % items.length
        else if (event.key === 'End') nextIndex = items.length - 1
        items[nextIndex]?.focus()
      }
    }

    document.addEventListener('pointerdown', handleEvent)
    document.addEventListener('keydown', handleEvent)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('pointerdown', handleEvent)
      document.removeEventListener('keydown', handleEvent)
    }
  }, [menuRef, onClose, open, triggerRef])
}
