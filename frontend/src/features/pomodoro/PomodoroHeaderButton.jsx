import { Pause, Timer } from 'lucide-react'
import { formatCountdown, getPhaseMeta, getSessionTargetLabel } from './pomodoro.js'
import { usePomodoro } from './PomodoroProvider.jsx'

export function PomodoroHeaderButton() {
  const { activeSession, liveRemainingSeconds, isOvertime, openPanel } = usePomodoro()

  const isRunning = activeSession?.status === 'running'
  const isPaused = activeSession?.status === 'paused'
  const phase = activeSession?.phase || 'focus'
  const phaseMeta = getPhaseMeta(phase)
  const countdown = formatCountdown(liveRemainingSeconds)

  const toneClass = !activeSession
    ? ''
    : isOvertime
      ? ' is-overtime'
      : isPaused
        ? ' is-paused'
        : phase === 'focus'
          ? ' is-focus'
          : ' is-break'

  const targetLabel = getSessionTargetLabel(activeSession)
  const targetSuffix = targetLabel ? ` · ${targetLabel}` : ''
  const ariaLabel = !activeSession
    ? 'Abrir Pomodoro'
    : isOvertime
      ? `Pomodoro (${phaseMeta.label}${targetSuffix}) finalizado — abrir para concluir`
      : isPaused
        ? `Pomodoro pausado em ${countdown} (${phaseMeta.label}${targetSuffix})`
        : `Pomodoro em ${phaseMeta.label}: ${countdown} restantes${targetSuffix}`

  return <button
    type="button"
    className={`pomodoro-header-btn${toneClass}`}
    aria-label={ariaLabel}
    title={ariaLabel}
    onClick={openPanel}
  >
    {isPaused
      ? <Pause className="ui-icon" aria-hidden="true" />
      : <Timer className="ui-icon" aria-hidden="true" />}
    {isRunning && !isOvertime && <span className="pomodoro-live-dot" aria-hidden="true" />}
    <span className="pomodoro-header-label">
      {!activeSession
        ? 'Foco'
        : isOvertime
          ? 'Concluir'
          : countdown}
    </span>
  </button>
}
