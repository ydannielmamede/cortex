export const STATUSES = ['A fazer', 'Em andamento', 'Concluído']

export const PRIORITIES = [
  { value: 'baixa', label: 'Baixa', color: '#22c55e' },
  { value: 'média', label: 'Média', color: '#f59e0b' },
  { value: 'alta', label: 'Alta', color: '#ef4444' },
]

export const EISENHOWER_OPTIONS = [
  {
    value: '',
    code: 'INBOX',
    label: 'Caixa de entrada',
    shortTitle: 'Caixa de entrada',
    subtitle: 'Priorizar depois na Matriz',
    tone: 'inbox',
    color: '#64748b',
  },
  {
    value: 'Q1',
    code: 'Q1',
    label: 'Q1 · Fazer agora',
    shortTitle: 'Fazer agora',
    subtitle: 'Urgente e importante',
    tone: 'q1',
    color: '#ef4444',
  },
  {
    value: 'Q2',
    code: 'Q2',
    label: 'Q2 · Agendar',
    shortTitle: 'Agendar',
    subtitle: 'Importante, não urgente',
    tone: 'q2',
    color: '#2563eb',
  },
  {
    value: 'Q3',
    code: 'Q3',
    label: 'Q3 · Delegar ou resolver rápido',
    shortTitle: 'Delegar / Rápido',
    subtitle: 'Urgente, pouco importante',
    tone: 'q3',
    color: '#d97706',
  },
  {
    value: 'Q4',
    code: 'Q4',
    label: 'Q4 · Eliminar',
    shortTitle: 'Eliminar',
    subtitle: 'Nem urgente nem importante',
    tone: 'q4',
    color: '#64748b',
  },
]

export const Q2_PROMOTION_OPTIONS = [
  { value: 'default', label: '1 dia antes (padrão)' },
  { value: '0', label: 'No dia do prazo' },
  { value: '3', label: '3 dias antes' },
  { value: '7', label: '7 dias antes' },
  { value: '15', label: '15 dias antes' },
  { value: '30', label: '30 dias antes' },
  { value: '-1', label: 'Apenas manualmente' },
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
