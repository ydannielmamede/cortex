import { useEffect, useRef } from 'react'
import { animateCountValue, usePrefersReducedMotion } from '../../motion.js'

export function AnimatedCount({ value }) {
  const elementRef = useRef(null)
  const shouldReduceMotion = usePrefersReducedMotion()

  useEffect(() => {
    if (!elementRef.current) return undefined
    if (shouldReduceMotion) {
      elementRef.current.textContent = value.toLocaleString('pt-BR')
      return undefined
    }
    return animateCountValue(value, (current) => {
      if (elementRef.current) elementRef.current.textContent = Math.round(current).toLocaleString('pt-BR')
    })
  }, [shouldReduceMotion, value])

  return <span ref={elementRef}>{shouldReduceMotion ? value.toLocaleString('pt-BR') : '0'}</span>
}
