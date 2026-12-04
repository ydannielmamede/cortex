import { useEffect, useState } from 'react'

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia(REDUCED_MOTION_QUERY).matches
}

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => prefersReducedMotion())

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY)
    const handleChange = () => setReduced(mediaQuery.matches)
    handleChange()
    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [])

  return reduced
}

export function readCssDurationMs(variableName, fallbackMs = 150) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return fallbackMs
  const raw = window.getComputedStyle(document.documentElement).getPropertyValue(variableName).trim()
  if (!raw) return fallbackMs
  if (raw.endsWith('ms')) {
    const parsed = Number.parseFloat(raw)
    return Number.isFinite(parsed) ? parsed : fallbackMs
  }
  if (raw.endsWith('s')) {
    const parsed = Number.parseFloat(raw)
    return Number.isFinite(parsed) ? parsed * 1000 : fallbackMs
  }
  return fallbackMs
}

export function usePresence(isOpen, {
  enterVar = '--duracao-media',
  exitVar = '--duracao-rapida',
  fallbackEnterMs = 250,
  fallbackExitMs = 150,
} = {}) {
  const [state, setState] = useState(() => (
    isOpen ? { mounted: true, phase: 'entering' } : { mounted: false, phase: 'exited' }
  ))

  useEffect(() => {
    if (isOpen) {
      setState({ mounted: true, phase: 'entering' })
      const enterMs = readCssDurationMs(enterVar, fallbackEnterMs)
      const timer = window.setTimeout(() => {
        setState((current) => (current.mounted && current.phase === 'entering'
          ? { mounted: true, phase: 'entered' }
          : current))
      }, enterMs + 20)
      return () => window.clearTimeout(timer)
    }

    let timer = null
    setState((current) => {
      if (!current.mounted || current.phase === 'exited') return current
      const exitMs = readCssDurationMs(exitVar, fallbackExitMs)
      timer = window.setTimeout(() => {
        setState({ mounted: false, phase: 'exited' })
      }, exitMs + 20)
      return { mounted: true, phase: 'exiting' }
    })
    return () => {
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [enterVar, exitVar, fallbackEnterMs, fallbackExitMs, isOpen])

  const isAnimating = state.phase === 'entering' || state.phase === 'exiting'
  return {
    mounted: state.mounted,
    phase: state.phase,
    isAnimating,
    willChangeStyle: isAnimating ? { willChange: 'transform, opacity' } : undefined,
  }
}

export function useTemporaryWillChange(triggerKey, durationVar = '--duracao-media', fallbackMs = 250) {
  const [active, setActive] = useState(true)

  useEffect(() => {
    setActive(true)
    const durationMs = readCssDurationMs(durationVar, fallbackMs)
    const timer = window.setTimeout(() => setActive(false), durationMs + 30)
    return () => window.clearTimeout(timer)
  }, [durationVar, fallbackMs, triggerKey])

  return active ? { willChange: 'transform, opacity' } : undefined
}

export function animateCountValue(targetValue, onUpdate) {
  if (prefersReducedMotion()) {
    onUpdate(targetValue)
    return () => {}
  }
  const durationMs = readCssDurationMs('--duracao-media', 250)
  const startTime = performance.now()
  let frameId = 0

  function step(now) {
    const progress = Math.min(1, (now - startTime) / durationMs)
    const eased = 1 - Math.pow(1 - progress, 3)
    onUpdate(targetValue * eased)
    if (progress < 1) {
      frameId = window.requestAnimationFrame(step)
    } else {
      onUpdate(targetValue)
    }
  }

  frameId = window.requestAnimationFrame(step)
  return () => window.cancelAnimationFrame(frameId)
}

export function getDropAnimationConfig(reducedMotion = false) {
  if (reducedMotion) return { duration: 0 }
  return {
    duration: 180,
    easing: 'cubic-bezier(0.2, 0, 0, 1)',
    keyframes({ transform: { initial, final } }) {
      return [
        { transform: `translate3d(${initial.x}px, ${initial.y}px, 0) scale(${initial.scaleX}, ${initial.scaleY})` },
        { transform: `translate3d(${final.x}px, ${final.y}px, 0) scale(${final.scaleX}, ${final.scaleY})` },
      ]
    },
  }
}

export function getStaggerStyle(index, stepMs = 35, maxItems = 10) {
  const clampedIndex = Math.max(0, Math.min(index, maxItems))
  return { '--stagger-delay': `${clampedIndex * stepMs}ms` }
}
