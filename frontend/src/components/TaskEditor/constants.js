export const STATUSES = ['A fazer', 'Em andamento', 'Concluído']

export const PRIORITIES = [
  { value: 'baixa', label: 'Baixa', color: '#22c55e' },
  { value: 'média', label: 'Média', color: '#f59e0b' },
  { value: 'alta', label: 'Alta', color: '#ef4444' },
]

export const ESTIMATED_TIME_OPTIONS = [
  { value: '15', label: '15 min' },
  { value: '30', label: '30 min' },
  { value: '60', label: '1 h' },
  { value: '120', label: '2 h' },
]

export const REPEAT_MODE_OPTIONS = [
  { value: 'none', label: 'Não repetir' },
  { value: 'daily', label: 'Todo dia' },
  { value: 'weekdays', label: 'Todo dia útil' },
  { value: 'selected_weekdays', label: 'Dias da semana escolhidos' },
  { value: 'selected_weekdays_interval', label: 'Dias escolhidos a cada N semanas' },
  { value: 'weekly', label: 'Toda semana' },
  { value: 'monthly', label: 'Todo mês' },
  { value: 'monthly_interval', label: 'A cada N meses' },
  { value: 'every_n_days', label: 'A cada N dias' },
]

export const WEEKDAYS = [
  { value: 1, label: 'Seg' },
  { value: 2, label: 'Ter' },
  { value: 3, label: 'Qua' },
  { value: 4, label: 'Qui' },
  { value: 5, label: 'Sex' },
  { value: 6, label: 'Sáb' },
  { value: 7, label: 'Dom' },
]
