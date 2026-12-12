export const POMODORO_PHASES = [
  { value: 'focus', label: 'Foco', shortLabel: 'Foco' },
  { value: 'short_break', label: 'Pausa curta', shortLabel: 'Pausa' },
  { value: 'long_break', label: 'Pausa longa', shortLabel: 'Pausa longa' },
]

export const POMODORO_TARGET_KINDS = [
  { value: 'task', label: 'Tarefa' },
  { value: 'project', label: 'Projeto' },
  { value: 'time_block', label: 'Bloco hoje' },
  { value: 'free', label: 'Livre' },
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

export function computeTimeBlockPomodoroPlan(durationMinutes, settings = null) {
  const safeDuration = Math.max(1, Math.floor(Number(durationMinutes) || 1))
  const focus = Math.max(1, Number(settings?.focus_minutes) || 25)
  const shortBreak = Math.max(1, Number(settings?.short_break_minutes) || 5)
  const longBreak = Math.max(1, Number(settings?.long_break_minutes) || 15)
  const cyclesBeforeLong = Math.max(1, Number(settings?.cycles_before_long_break) || 4)

  if (safeDuration < focus) {
    return { plannedCycles: 1, focusMinutes: safeDuration }
  }

  let cycles = 0
  let used = 0
  while (true) {
    if (cycles > 0) {
      const breakMinutes = cycles % cyclesBeforeLong === 0 ? longBreak : shortBreak
      if (used + breakMinutes + focus > safeDuration) break
      used += breakMinutes
    }
    if (used + focus > safeDuration) break
    used += focus
    cycles += 1
  }
  return { plannedCycles: Math.max(1, cycles), focusMinutes: focus }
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

export function formatCycleCount(cycles) {
  const count = Math.max(0, Math.floor(Number(cycles) || 0))
  return `${count} ${count === 1 ? 'ciclo' : 'ciclos'}`
}

export function getSessionTargetLabel(session) {
  if (!session) return ''
  return session.target_label || session.time_block_title || session.task_title || session.project_title || ''
}

export function isSameFocusTarget(session, target) {
  if (!session || !target) return false
  if (target.timeBlockId != null) {
    return Number(session.time_block_id) === Number(target.timeBlockId)
  }
  if (target.taskId != null) {
    return session.time_block_id == null && Number(session.task_id) === Number(target.taskId)
  }
  if (target.projectId != null) {
    return (
      session.time_block_id == null
      && session.task_id == null
      && Number(session.project_id) === Number(target.projectId)
    )
  }
  return false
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
    .filter((task) => (
      task
      && !task.is_project
      && !task.is_reminder
      && !task.is_recurring
      && task.status !== 'Concluído'
    ))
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

export function selectFocusableProjects(projects = []) {
  return projects
    .filter((project) => project && project.is_project && !project.is_archived)
    .slice()
    .sort((left, right) => {
      const leftDone = left.status === 'Concluído' ? 1 : 0
      const rightDone = right.status === 'Concluído' ? 1 : 0
      if (leftDone !== rightDone) return leftDone - rightDone
      return (left.title || '').localeCompare(right.title || '', 'pt-BR')
    })
}
