import { addDays, format } from 'date-fns'

export function isAllDayDueAt(dueAt) {
  if (!dueAt || typeof dueAt !== 'string') return false
  const timePart = dueAt.slice(11, 16)
  return !timePart || timePart === '00:00'
}

export function isTaskOverdue(task, now = new Date()) {
  if (task.status === 'Concluído' || !task.due_at) return false
  if (isAllDayDueAt(task.due_at)) {
    return task.due_at.slice(0, 10) < format(now, 'yyyy-MM-dd')
  }
  return new Date(task.due_at) < now
}

export function getOverdueRescheduleDueAt(dueAt, now = new Date()) {
  const time = dueAt?.slice(11, 16)
  if (!time || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new Error('O horário do prazo está inválido.')
  }
  if (time === '00:00') {
    return `${format(now, 'yyyy-MM-dd')}T00:00:00`
  }

  const [hours, minutes] = time.split(':').map(Number)
  const dueTimeToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hours,
    minutes,
  )
  const targetDate = dueTimeToday > now ? now : addDays(now, 1)

  return `${format(targetDate, 'yyyy-MM-dd')}T${time}:00`
}
