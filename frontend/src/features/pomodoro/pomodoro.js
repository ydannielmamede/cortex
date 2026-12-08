export const POMODORO_PHASES = [
  { value: 'focus', label: 'Foco', shortLabel: 'Foco' },
  { value: 'short_break', label: 'Pausa curta', shortLabel: 'Pausa' },
  { value: 'long_break', label: 'Pausa longa', shortLabel: 'Pausa longa' },
]

export const POMODORO_PRESETS = [
  {
    id: 'classic',
    label: 'Clássico 25/5',
    focus_minutes: 25,
    short_break_minutes: 5,
    long_break_minutes: 15,
    cycles_before_long_break: 4,
  },
  {
    id: 'deep',
    label: 'Profundo 50/10',
    focus_minutes: 50,
    short_break_minutes: 10,
    long_break_minutes: 20,
    cycles_before_long_break: 3,
  },
  {
    id: 'sprint',
    label: 'Sprint 15/3',
    focus_minutes: 15,
    short_break_minutes: 3,
    long_break_minutes: 10,
    cycles_before_long_break: 4,
  },
]

export function getPhaseMeta(phase) {
  return POMODORO_PHASES.find((item) => item.value === phase) || POMODORO_PHASES[0]
}

export function getPhaseDurationMinutes(settings, phase) {
  if (!settings) return phase === 'focus' ? 25 : phase === 'short_break' ? 5 : 15
  if (phase === 'short_break') return settings.short_break_minutes ?? 5
  if (phase === 'long_break') return settings.long_break_minutes ?? 15
  return settings.focus_minutes ?? 25
}

export function formatCountdown(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(Number(totalSeconds) || 0))
  const hours = Math.floor(safeSeconds / 3600)
  const minutes = Math.floor((safeSeconds % 3600) / 60)
  const seconds = safeSeconds % 60
  const mm = String(minutes).padStart(2, '0')
  const ss = String(seconds).padStart(2, '0')
  if (hours > 0) return `${hours}:${mm}:${ss}`
  return `${mm}:${ss}`
}

export function formatFocusedMinutes(minutes) {
  const safeMinutes = Math.max(0, Math.round(Number(minutes) || 0))
  if (safeMinutes < 60) return `${safeMinutes} min`
  const hours = Math.floor(safeMinutes / 60)
  const remainder = safeMinutes % 60
  return remainder > 0 ? `${hours}h ${remainder}min` : `${hours}h`
}

export function computeLiveRemainingSeconds(session, nowMs = Date.now(), serverOffsetMs = 0) {
  if (!session) return 0
  if (session.status !== 'running') {
    return Math.max(0, Math.floor(session.remaining_seconds || 0))
  }
  const endsAtMs = session.ends_at ? Date.parse(session.ends_at) : Number.NaN
  if (!Number.isFinite(endsAtMs)) {
    return Math.max(0, Math.floor(session.remaining_seconds || 0))
  }
  const estimatedServerNowMs = nowMs + serverOffsetMs
  return Math.max(0, Math.ceil((endsAtMs - estimatedServerNowMs) / 1000))
}

export function computeProgressPercent(plannedSeconds, remainingSeconds) {
  const planned = Math.max(1, Number(plannedSeconds) || 1)
  const remaining = Math.max(0, Math.min(planned, Number(remainingSeconds) || 0))
  return Math.round(((planned - remaining) / planned) * 100)
}

export function buildDocumentTitle(session, remainingSeconds) {
  if (!session) return 'Cortex'
  const phaseLabel = getPhaseMeta(session.phase).shortLabel
  const formatted = formatCountdown(remainingSeconds)
  if (session.status === 'paused') {
    return `Pausado · ${formatted} · ${phaseLabel} — Cortex`
  }
  if (remainingSeconds <= 0) {
    return `Tempo esgotado · ${phaseLabel} — Cortex`
  }
  return `${formatted} · ${phaseLabel} — Cortex`
}

export function selectFocusableTasks(tasks = [], todayIso = '') {
  return tasks
    .filter((task) => task && !task.is_project && task.status !== 'Concluído')
    .slice()
    .sort((left, right) => {
      const rank = (item) => {
        if (item.status === 'Em andamento') return 0
        const dueDate = item.due_at?.slice(0, 10) || ''
        if (dueDate && todayIso && dueDate <= todayIso) return 1
        if (item.priority === 'alta') return 2
        return 3
      }
      const rankDiff = rank(left) - rank(right)
      if (rankDiff !== 0) return rankDiff
      return (left.title || '').localeCompare(right.title || '', 'pt-BR')
    })
}
