import { addDays, addMonths, format, isSameMonth, startOfMonth, startOfWeek } from 'date-fns'
import { ptBR } from 'date-fns/locale'

export function getCompletedTaskDate(task) {
  if (!task.completed_at) return null
  const parsedDate = new Date(/[zZ]|[+-]\d{2}:\d{2}$/.test(task.completed_at) ? task.completed_at : `${task.completed_at}Z`)
  return Number.isNaN(parsedDate.getTime()) ? null : format(parsedDate, 'yyyy-MM-dd')
}

export function isCompletedTaskBeforeToday(task, today) {
  const completedDate = getCompletedTaskDate(task)
  return completedDate === null || completedDate < today
}

function capitalize(value) {
  return value.charAt(0).toLocaleUpperCase('pt-BR') + value.slice(1)
}

function getHistoryPeriod(date, todayDate) {
  const yesterday = format(addDays(todayDate, -1), 'yyyy-MM-dd')
  if (date === yesterday) return { key: 'yesterday', label: 'Ontem' }

  const dateValue = new Date(`${date}T12:00:00`)
  const weekStart = format(startOfWeek(todayDate, { weekStartsOn: 1 }), 'yyyy-MM-dd')
  if (date >= weekStart && date < yesterday) return { key: 'this-week', label: 'Esta semana' }
  if (isSameMonth(dateValue, todayDate)) return { key: 'this-month', label: 'Este mês' }

  const previousMonthStart = format(startOfMonth(addMonths(todayDate, -1)), 'yyyy-MM-dd')
  const currentMonthStart = format(startOfMonth(todayDate), 'yyyy-MM-dd')
  if (date >= previousMonthStart && date < currentMonthStart) return { key: 'previous-month', label: 'Mês passado' }

  return { key: format(dateValue, 'yyyy-MM'), label: capitalize(format(dateValue, 'MMMM yyyy', { locale: ptBR })) }
}

function getDayLabel(date, periodKey) {
  if (periodKey === 'yesterday') return 'Ontem'
  return capitalize(format(new Date(`${date}T12:00:00`), "EEEE, d 'de' MMMM", { locale: ptBR }))
}

export function groupCompletedHistoryTasks(tasks, today) {
  const todayDate = new Date(`${today}T12:00:00`)
  const periods = new Map()
  const undatedTasks = []
  const sortedTasks = [...tasks].sort((left, right) => {
    const dateOrder = (getCompletedTaskDate(right) || '').localeCompare(getCompletedTaskDate(left) || '')
    return dateOrder || left.title.localeCompare(right.title, 'pt-BR')
  })

  for (const task of sortedTasks) {
    const completedDate = getCompletedTaskDate(task)
    if (completedDate === today) continue
    if (!completedDate || completedDate > today) {
      undatedTasks.push(task)
      continue
    }

    const period = getHistoryPeriod(completedDate, todayDate)
    if (!periods.has(period.key)) periods.set(period.key, { ...period, days: new Map() })
    const periodGroup = periods.get(period.key)
    if (!periodGroup.days.has(completedDate)) {
      periodGroup.days.set(completedDate, {
        key: completedDate,
        label: getDayLabel(completedDate, period.key),
        tasks: [],
      })
    }
    periodGroup.days.get(completedDate).tasks.push(task)
  }

  const orderedPeriodKeys = ['yesterday', 'this-week', 'this-month', 'previous-month']
  const groups = orderedPeriodKeys
    .filter((key) => periods.has(key))
    .map((key) => periods.get(key))
  const olderPeriods = [...periods.entries()]
    .filter(([key]) => !orderedPeriodKeys.includes(key))
    .sort(([left], [right]) => right.localeCompare(left))
    .map(([, group]) => group)

  return [
    ...groups,
    ...olderPeriods,
    ...(undatedTasks.length
      ? [{ key: 'unknown', label: 'Data de conclusão desconhecida', days: [{ key: 'unknown', label: 'Sem data registrada', tasks: undatedTasks }] }]
      : []),
  ].map((group) => ({
    ...group,
    days: [...group.days.values()].sort((left, right) => right.key.localeCompare(left.key)),
  }))
}
