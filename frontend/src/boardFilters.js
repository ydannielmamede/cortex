import { addDays, format } from 'date-fns'

export const BOARD_FILTER_REMINDERS = '__reminders__'
export const KANBAN_WIP_LIMIT = 3

export function filterBoardSourceTasks(tasks = [], { boardProjectId = '', selectedProjectTaskIds = null } = {}) {
  const nonRecurringTasks = tasks.filter((task) => !task.is_recurring)
  if (boardProjectId === BOARD_FILTER_REMINDERS) {
    return nonRecurringTasks.filter((task) => !task.is_project && Boolean(task.is_reminder))
  }
  if (selectedProjectTaskIds) {
    return nonRecurringTasks.filter((task) => selectedProjectTaskIds.has(task.id))
  }
  return nonRecurringTasks.filter((task) => !task.is_project)
}

function getLocalDateFromApiTimestamp(timestamp) {
  const parsedDate = new Date(/[zZ]|[+-]\d{2}:\d{2}$/.test(timestamp) ? timestamp : `${timestamp}Z`)
  return Number.isNaN(parsedDate.getTime()) ? null : format(parsedDate, 'yyyy-MM-dd')
}

export function isCompletedTaskVisible(task, scope, today) {
  if (scope === 'all') return true
  if (!task.completed_at) return false

  const completedDate = getLocalDateFromApiTimestamp(task.completed_at)
  if (completedDate === null || completedDate > today) return false
  if (scope === 'relevant') return completedDate === today

  // “Semana” inclui hoje e os seis dias anteriores.
  const firstWeekDate = format(addDays(new Date(`${today}T12:00:00`), -6), 'yyyy-MM-dd')
  return completedDate >= firstWeekDate
}

export function isBoardTaskVisible(task, {
  scope = 'relevant',
  isFilteredBoard = true,
  today,
  weekStart,
  weekEnd,
  newlyCreatedBoardTaskIds = null,
}) {
  if (task.status === 'Concluído') return isCompletedTaskVisible(task, 'relevant', today)
  if (!isFilteredBoard) return true
  if (task.status === 'Em andamento') return true
  if ((task.effective_eisenhower_quadrant ?? task.eisenhower_quadrant) === 'Q1') return true
  if (task.status === 'A fazer' && newlyCreatedBoardTaskIds?.has(task.id)) return true
  if (!task.due_at) return false
  const dueDate = task.due_at.slice(0, 10)
  if (scope === 'week') return dueDate <= today || (dueDate >= weekStart && dueDate <= weekEnd)
  return dueDate <= today
}
