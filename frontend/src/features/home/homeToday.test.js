import { describe, expect, it } from 'vitest'
import { filterHomeTodayTasks } from './homeToday.js'

describe('filterHomeTodayTasks', () => {
  it('esconde ocorrências recorrentes de dias anteriores sem concluir o lembrete', () => {
    const yesterday = {
      id: 1,
      title: 'Dormir',
      is_reminder: true,
      is_recurring: true,
      status: 'A fazer',
      due_at: '2026-12-10T23:30:00',
    }

    expect(filterHomeTodayTasks([yesterday], '2026-12-11')).toEqual([])
    expect(yesterday.status).toBe('A fazer')
  })

  it('mantém lembretes recorrentes de hoje e lembretes únicos atrasados', () => {
    const todayRecurring = {
      id: 1,
      title: 'Dormir',
      is_reminder: true,
      is_recurring: true,
      status: 'A fazer',
      due_at: '2026-12-11T23:30:00',
    }
    const overdueOneTime = {
      id: 2,
      title: 'Consulta',
      is_reminder: true,
      is_recurring: false,
      status: 'A fazer',
      due_at: '2026-12-10T09:00:00',
    }

    expect(filterHomeTodayTasks([todayRecurring, overdueOneTime], '2026-12-11').map((task) => task.id)).toEqual([2, 1])
  })
})
