import { addDays, differenceInCalendarDays, format } from 'date-fns'
import { getEffectiveQuadrant } from '../board/eisenhower.js'

export function getDayGreeting(date = new Date()) {
  const hour = date.getHours()
  if (hour < 12) return 'Bom dia'
  if (hour < 18) return 'Boa tarde'
  return 'Boa noite'
}

export function formatEstimatedMinutes(totalMinutes) {
  const safe = Math.max(0, Number(totalMinutes) || 0)
  if (safe < 60) return `${safe} min`
  const hours = Math.floor(safe / 60)
  const minutes = safe % 60
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`
}

export function computeDayProgress({ completedToday = 0, remainingToday = 0 }) {
  const safeCompleted = Math.max(0, Number(completedToday) || 0)
  const safeRemaining = Math.max(0, Number(remainingToday) || 0)
  const total = safeCompleted + safeRemaining
  const percent = total > 0 ? Math.round((safeCompleted / total) * 100) : 0
  return {
    completed: safeCompleted,
    remaining: safeRemaining,
    total,
    percent,
  }
}

export function isDayCompletelyFree({ overdue = 0, dueTodayOpen = 0, inProgress = 0, q1Open = 0 }) {
  return overdue === 0 && dueTodayOpen === 0 && inProgress === 0 && q1Open === 0
}

export function buildOrientationMessage({
  highPriority = 0,
  overdue = 0,
  dueTodayOpen = 0,
  inProgress = 0,
  q1Open = 0,
  completedToday = 0,
  estimatedMinutesRemaining = 0,
}) {
  if (isDayCompletelyFree({ overdue, dueTodayOpen, inProgress, q1Open })) {
    return completedToday > 0
      ? `Dia livre e missão cumprida: você concluiu ${completedToday} ${completedToday === 1 ? 'tarefa' : 'tarefas'} hoje.`
      : 'Dia livre: sem tarefas atrasadas, previstas para hoje ou em andamento.'
  }

  const parts = []
  if (q1Open > 0) {
    parts.push(`${q1Open} em Q1`)
  } else if (highPriority > 0) {
    parts.push(`${highPriority} ${highPriority === 1 ? 'prioridade alta' : 'prioridades altas'}`)
  }
  if (overdue > 0) {
    parts.push(`${overdue} ${overdue === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'}`)
  }
  if (dueTodayOpen > 0) {
    parts.push(`${dueTodayOpen} ${dueTodayOpen === 1 ? 'prevista para hoje' : 'previstas para hoje'}`)
  }
  if (inProgress > 0 && parts.length < 3) {
    parts.push(`${inProgress} em andamento`)
  }
  if (estimatedMinutesRemaining > 0) {
    parts.push(`aproximadamente ${formatEstimatedMinutes(estimatedMinutesRemaining)} planejados`)
  }

  if (!parts.length) {
    return 'Você tem tarefas em aberto para avançar hoje.'
  }
  const sentence = parts.length === 1
    ? parts[0]
    : `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`
  return `Você tem ${sentence}.`
}

function describeOverdueDays(dueDate, today) {
  const days = differenceInCalendarDays(
    new Date(`${today}T12:00:00`),
    new Date(`${dueDate}T12:00:00`),
  )
  if (days <= 1) return 'Atrasada desde ontem'
  return `Atrasada há ${days} dias`
}

function classifyFocusCandidate(task, today) {
  const dueDate = task.due_at?.slice(0, 10) || null
  const isOverdue = Boolean(dueDate && dueDate < today)
  const isToday = Boolean(dueDate && dueDate === today)
  const isInProgress = !task.is_reminder && task.status === 'Em andamento'
  const isHigh = task.priority === 'alta'
  const effectiveQuadrant = getEffectiveQuadrant(task)
  const isQ1 = effectiveQuadrant === 'Q1'
  const promotedToday = Boolean(task.promoted_for_today)

  if (isOverdue && (isQ1 || isHigh)) {
    return {
      rank: 0,
      reason: isQ1
        ? `${describeOverdueDays(dueDate, today)} · Q1`
        : `${describeOverdueDays(dueDate, today)} · prioridade alta`,
      shortReason: isQ1 ? 'Atrasada · Q1' : 'Atrasada · alta',
      tone: 'danger',
    }
  }
  if (isInProgress) {
    return {
      rank: 1,
      reason: isOverdue
        ? `Já iniciada e ${describeOverdueDays(dueDate, today).toLowerCase()}`
        : isQ1
          ? promotedToday
            ? 'Já iniciada no Quadro · Q2 em Q1 hoje'
            : 'Já iniciada no Quadro · Q1'
          : isHigh
            ? 'Já iniciada no Quadro · prioridade alta'
            : 'Já iniciada no Quadro',
      shortReason: isQ1 ? 'Em andamento · Q1' : 'Já iniciada',
      tone: isQ1 ? 'danger' : 'accent',
    }
  }
  if (isQ1 && isToday) {
    return {
      rank: 2,
      reason: promotedToday ? 'Q2 promovida para Q1 hoje' : 'Q1 · prevista para hoje',
      shortReason: promotedToday ? 'Q1 hoje (Q2)' : 'Q1 · hoje',
      tone: 'danger',
    }
  }
  if (isQ1) {
    return {
      rank: 3,
      reason: promotedToday ? 'Q2 promovida para Q1 hoje' : 'Q1 · fazer agora',
      shortReason: promotedToday ? 'Q1 hoje (Q2)' : 'Q1',
      tone: 'danger',
    }
  }
  if (isOverdue) {
    return {
      rank: 4,
      reason: describeOverdueDays(dueDate, today),
      shortReason: 'Atrasada',
      tone: 'danger',
    }
  }
  if (isToday && isHigh) {
    return {
      rank: 5,
      reason: 'Prevista para hoje · prioridade alta',
      shortReason: 'Hoje · alta',
      tone: 'warning',
    }
  }
  if (isToday) {
    return {
      rank: 6,
      reason: 'Prevista para hoje',
      shortReason: 'Hoje',
      tone: 'accent',
    }
  }
  if (isHigh) {
    return {
      rank: 7,
      reason: 'Prioridade alta em aberto',
      shortReason: 'Prioridade alta',
      tone: 'warning',
    }
  }
  return null
}

export function computeEisenhowerOverview(tasks = [], today) {
  const windowStart = format(addDays(new Date(`${today}T12:00:00`), -6), 'yyyy-MM-dd')
  let inboxCount = 0
  let q1Open = 0
  let q2Open = 0
  let promotedTodayCount = 0
  let completedQ1Last7 = 0
  let completedQ2Last7 = 0

  for (const task of tasks) {
    if (task.is_project) continue
    if (task.status !== 'Concluído') {
      const effectiveQuadrant = getEffectiveQuadrant(task)
      if (!effectiveQuadrant) inboxCount += 1
      else if (effectiveQuadrant === 'Q1') q1Open += 1
      else if (effectiveQuadrant === 'Q2') q2Open += 1
      if (task.promoted_for_today) promotedTodayCount += 1
      continue
    }

    const completedDate = task.completed_at?.slice(0, 10) || null
    if (!completedDate || completedDate < windowStart || completedDate > today) continue
    if (task.eisenhower_quadrant === 'Q1') completedQ1Last7 += 1
    else if (task.eisenhower_quadrant === 'Q2') completedQ2Last7 += 1
  }

  const totalQ1Q2Last7 = completedQ1Last7 + completedQ2Last7
  const q2SharePercent = totalQ1Q2Last7 > 0 ? Math.round((completedQ2Last7 / totalQ1Q2Last7) * 100) : null

  return {
    inboxCount,
    q1Open,
    q2Open,
    promotedTodayCount,
    completedQ1Last7,
    completedQ2Last7,
    totalQ1Q2Last7,
    q2SharePercent,
  }
}

export function selectFocusPlan(tasks, today) {
  const candidates = tasks
    .filter((task) => !task.is_project && task.status !== 'Concluído')
    .map((task) => {
      const meta = classifyFocusCandidate(task, today)
      return meta ? { task, ...meta } : null
    })
    .filter(Boolean)
    .sort((left, right) => {
      if (left.rank !== right.rank) return left.rank - right.rank
      if (left.task.due_at && right.task.due_at) {
        return left.task.due_at.localeCompare(right.task.due_at)
      }
      if (left.task.due_at) return -1
      if (right.task.due_at) return 1
      return left.task.title.localeCompare(right.task.title, 'pt-BR')
    })

  return {
    primary: candidates[0] || null,
    alternatives: candidates.slice(1, 3),
  }
}

export function getOverdueTasks(tasks, today) {
  return tasks
    .filter((task) => !task.is_project && task.status !== 'Concluído' && task.due_at && task.due_at.slice(0, 10) < today)
    .sort((left, right) => left.due_at.localeCompare(right.due_at) || left.title.localeCompare(right.title, 'pt-BR'))
}

export function getPostponeDueAt(taskDueAt, now = new Date()) {
  const tomorrow = format(addDays(now, 1), 'yyyy-MM-dd')
  const timePart = taskDueAt && taskDueAt.length >= 16 ? taskDueAt.slice(11, 16) : '09:00'
  return `${tomorrow}T${timePart}:00`
}

export function selectAttentionProjects(projects = [], limit = 3) {
  const openProjects = projects.filter(
    (project) => !(project.total_tasks > 0 && project.completed_tasks === project.total_tasks),
  )
  const selected = []
  const usedIds = new Set()

  function pick(candidate, reason, tone) {
    if (!candidate || usedIds.has(candidate.id) || selected.length >= limit) return
    usedIds.add(candidate.id)
    selected.push({ ...candidate, attentionReason: reason, attentionTone: tone })
  }

  // 1. Projeto mais atrasado
  const mostOverdue = [...openProjects]
    .filter((project) => project.overdue_tasks > 0)
    .sort((a, b) => b.overdue_tasks - a.overdue_tasks || a.title.localeCompare(b.title, 'pt-BR'))[0]
  pick(mostOverdue, 'Com atrasos', 'danger')

  // 2. Projeto com trabalho em andamento
  const mostInProgress = [...openProjects]
    .filter((project) => !usedIds.has(project.id) && project.in_progress_tasks > 0)
    .sort((a, b) => b.in_progress_tasks - a.in_progress_tasks || a.title.localeCompare(b.title, 'pt-BR'))[0]
  pick(mostInProgress, 'Em andamento', 'accent')

  // 3. Projeto mais próximo de concluir
  const closestToDone = [...openProjects]
    .filter((project) => !usedIds.has(project.id) && project.total_tasks > 0 && project.completed_tasks > 0)
    .sort((a, b) => b.progress_percent - a.progress_percent || b.completed_tasks - a.completed_tasks)[0]
  pick(closestToDone, 'Quase concluído', 'success')

  return selected
}
