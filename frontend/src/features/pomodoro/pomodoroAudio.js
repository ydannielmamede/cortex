import { getPhaseMeta } from './pomodoro.js'

export function playPomodoroChime(phase = 'focus') {
  if (typeof window === 'undefined') return
  const AudioCtx = window.AudioContext || window.webkitAudioContext
  if (!AudioCtx) return

  try {
    const context = new AudioCtx()
    const now = context.currentTime
    // Foco concluído: acorde ascendente suave; Pausa concluída: dois toques claros
    const notes = phase === 'focus' ? [523.25, 659.25, 783.99] : [659.25, 880]

    notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const start = now + index * 0.16
      const duration = 0.42

      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(frequency, start)

      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)

      oscillator.connect(gain)
      gain.connect(context.destination)

      oscillator.start(start)
      oscillator.stop(start + duration + 0.02)
    })

    window.setTimeout(() => {
      void context.close().catch(() => {})
    }, 1500)
  } catch {
    // Navegador pode bloquear autoplay sem interação recente; ignora silenciosamente.
  }
}

export function getBrowserNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  return window.Notification.permission
}

export async function requestBrowserNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  try {
    return await window.Notification.requestPermission()
  } catch {
    return window.Notification.permission
  }
}

export function sendPomodoroBrowserNotification(phase, taskTitle = '') {
  if (typeof window === 'undefined' || !('Notification' in window)) return
  if (window.Notification.permission !== 'granted') return

  const meta = getPhaseMeta(phase)
  const title = phase === 'focus'
    ? 'Pomodoro concluído!'
    : `${meta.label} concluída!`
  const body = phase === 'focus'
    ? (taskTitle ? `Você concluiu um ciclo em "${taskTitle}". Hora de descansar.` : 'Você concluiu um ciclo de foco. Hora de descansar.')
    : 'Pausa encerrada. Pronto para o próximo ciclo de foco?'

  try {
    new window.Notification(title, {
      body,
      tag: 'cortex-pomodoro-finished',
    })
  } catch {
    // Alguns navegadores móveis bloqueiam `new Notification()` fora de service worker.
  }
}
