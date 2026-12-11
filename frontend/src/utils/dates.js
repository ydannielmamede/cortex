import { addDays, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { getAppNow } from './appClock.js'

export function localDateToday() {
  return format(getAppNow(), 'yyyy-MM-dd')
}

export function formatProjectTaskDueDate(date, time) {
  const now = getAppNow()
  const today = format(now, 'yyyy-MM-dd')
  const hasExplicitTime = Boolean(time && time !== '00:00')
  if (date === today) return hasExplicitTime ? `Hoje, ${time}` : 'Hoje · dia todo'
  if (date === format(addDays(now, 1), 'yyyy-MM-dd')) {
    return hasExplicitTime ? `Amanhã, ${time}` : 'Amanhã'
  }
  const formattedDate = format(new Date(`${date}T12:00:00`), 'EEE, d MMM', { locale: ptBR })
  return formattedDate.charAt(0).toLocaleUpperCase('pt-BR') + formattedDate.slice(1).replace(/\./g, '')
}
