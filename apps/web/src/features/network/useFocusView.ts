import { useEffect, useRef, useState } from 'react'

export function useFocusView() {
  const root = useRef<HTMLElement>(null)
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    if (!focused) return
    const dialog = root.current
    const trigger = document.activeElement
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const inactive: HTMLElement[] = []
    for (let current = dialog; current?.parentElement; current = current.parentElement) {
      for (const other of current.parentElement.children) {
        if (other instanceof HTMLElement && other !== current && !other.inert) {
          inactive.push(other)
          other.inert = true
        }
      }
    }
    dialog?.focus()
    return () => {
      document.body.style.overflow = previous
      for (const other of inactive) other.inert = false
      if (trigger instanceof HTMLElement) trigger.focus()
    }
  }, [focused])
  return {root, focused, setFocused}
}
