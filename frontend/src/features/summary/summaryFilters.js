import { addDays, differenceInCalendarDays, format } from 'date-fns'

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

export function isDayCompletelyFree({ overdue = 0, dueTodayOpen = 0, inProgress = 0 }) {
  return overdue === 0 && dueTodayOpen === 0 && inProgress === 0
}

export function buildOrientationMessage({
  highPriority = 0,
  overdue = 0,
  dueTodayOpen = 0,
  inProgress = 0,
  completedToday = 0,
  estimatedMinutesRemaining = 0,
}) {
  if (isDayCompletelyFree({ overdue, dueTodayOpen, inProgress })) {
    return completedToday > 0
      ? `Dia livre e missão cumprida: você concluiu ${completedToday} ${completedToday === 1 ? 'tarefa' : 'tarefas'} hoje.`
      : 'Dia livre: sem tarefas atrasadas, previstas para hoje ou em andamento.'
  }

  const parts = []
  if (highPriority > 0) {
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

  if (isOverdue && isHigh) {
    return {
      rank: 0,
      reason: `${describeOverdueDays(dueDate, today)} · prioridade alta`,
      shortReason: 'Atrasada · alta',
      tone: 'danger',
    }
  }
  if (isInProgress) {
    return {
      rank: 1,
      reason: isOverdue
        ? `Já iniciada e ${describeOverdueDays(dueDate, today).toLowerCase()}`
        : isHigh
          ? 'Já iniciada no Quadro · prioridade alta'
          : 'Já iniciada no Quadro',
      shortReason: 'Já iniciada',
      tone: 'accent',
    }
  }
  if (isOverdue) {
    return {
      rank: 2,
      reason: describeOverdueDays(dueDate, today),
      shortReason: 'Atrasada',
      tone: 'danger',
    }
  }
  if (isToday && isHigh) {
    return {
      rank: 3,
      reason: 'Prevista para hoje · prioridade alta',
      shortReason: 'Hoje · alta',
      tone: 'warning',
    }
  }
  if (isToday) {
    return {
      rank: 4,
      reason: 'Prevista para hoje',
      shortReason: 'Hoje',
      tone: 'accent',
    }
  }
  if (isHigh) {
    return {
      rank: 5,
      reason: 'Prioridade alta em aberto',
      shortReason: 'Prioridade alta',
      tone: 'warning',
    }
  }
  return null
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
