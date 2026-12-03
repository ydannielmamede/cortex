import { addDays, format } from 'date-fns'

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
