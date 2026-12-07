import { describe, expect, it } from 'vitest'
import { getOverdueRescheduleDueAt, isAllDayDueAt, isTaskOverdue } from './deadlineActions.js'

describe('isTaskOverdue', () => {
  it('identifies incomplete tasks whose deadline has passed', () => {
    const now = new Date('2026-12-03T15:00:00')
    expect(isTaskOverdue({ status: 'A fazer', due_at: '2026-12-03T14:59:00' }, now)).toBe(true)
    expect(isTaskOverdue({ status: 'A fazer', due_at: '2026-12-03T15:01:00' }, now)).toBe(false)
    expect(isTaskOverdue({ status: 'Concluído', due_at: '2026-12-02T14:00:00' }, now)).toBe(false)
  })

  it('treats all-day items (00:00) as overdue only after the day ends', () => {
    const now = new Date('2026-12-03T23:59:00')
    expect(isAllDayDueAt('2026-12-03T00:00:00')).toBe(true)
    expect(isAllDayDueAt('2026-12-03T09:00:00')).toBe(false)
    expect(isTaskOverdue({ status: 'A fazer', due_at: '2026-12-03T00:00:00' }, now)).toBe(false)
    expect(isTaskOverdue({ status: 'A fazer', due_at: '2026-12-02T00:00:00' }, now)).toBe(true)
  })
})

describe('getOverdueRescheduleDueAt', () => {
  it('moves an overdue all-day task to today all-day', () => {
    expect(getOverdueRescheduleDueAt(
      '2026-12-02T00:00:00',
      new Date('2026-12-03T15:00:00'),
    )).toBe('2026-12-03T00:00:00')
  })

  it('moves an overdue task to today when its original time has not passed today', () => {
    expect(getOverdueRescheduleDueAt(
      '2026-12-02T18:30:00',
      new Date('2026-12-03T15:00:00'),
    )).toBe('2026-12-03T18:30:00')
  })

  it('moves an overdue task to tomorrow when its original time has passed', () => {
    expect(getOverdueRescheduleDueAt(
      '2026-12-02T08:30:00',
      new Date('2026-12-03T15:00:00'),
    )).toBe('2026-12-04T08:30:00')
  })

  it('rejects a missing or invalid original time', () => {
    expect(() => getOverdueRescheduleDueAt('2026-12-02', new Date('2026-12-03T15:00:00')))
      .toThrow('O horário do prazo está inválido.')
  })
})
