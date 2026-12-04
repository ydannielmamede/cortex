import { addDays, format } from 'date-fns'

export function isTaskOverdue(task, now = new Date()) {
  return task.status !== 'Concluído' && Boolean(task.due_at) && new Date(task.due_at) < now
}

export function getOverdueRescheduleDueAt(dueAt, now = new Date()) {
  const time = dueAt?.slice(11, 16)
  if (!time || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new Error('O horário do prazo está inválido.')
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
