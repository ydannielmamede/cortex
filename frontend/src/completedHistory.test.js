import { describe, expect, it } from 'vitest'
import { groupCompletedHistoryTasks, isCompletedTaskBeforeToday } from './completedHistory.js'

const today = '2026-12-03'

function task(id, completedAt) {
  return { id, title: `Tarefa ${id}`, completed_at: completedAt }
}

describe('isCompletedTaskBeforeToday', () => {
  it('identifies completed tasks older than today and treats missing dates as historical', () => {
    expect(isCompletedTaskBeforeToday(task(1, '2026-12-02T18:00:00'), today)).toBe(true)
    expect(isCompletedTaskBeforeToday(task(2, '2026-12-03T08:00:00'), today)).toBe(false)
    expect(isCompletedTaskBeforeToday(task(3, null), today)).toBe(true)
  })
})

describe('groupCompletedHistoryTasks', () => {
  it('groups previous completions by period and day in reverse chronological order', () => {
    const groups = groupCompletedHistoryTasks([
      task(1, '2026-12-01T10:00:00'),
      task(2, '2026-12-02T10:00:00'),
      task(3, '2026-11-18T10:00:00'),
      task(4, '2026-10-12T10:00:00'),
    ], today)

    expect(groups.map(({ key, label }) => ({ key, label }))).toEqual([
      { key: 'yesterday', label: 'Ontem' },
      { key: 'this-week', label: 'Esta semana' },
      { key: 'previous-month', label: 'Mês passado' },
      { key: '2026-10', label: 'Outubro 2026' },
    ])
    expect(groups[0].days[0]).toMatchObject({ label: 'Ontem', tasks: [{ id: 2 }] })
    expect(groups[1].days[0]).toMatchObject({ key: '2026-12-01', tasks: [{ id: 1 }] })
  })

  it('keeps tasks with unknown or invalid completion dates accessible', () => {
    const groups = groupCompletedHistoryTasks([
      task(1, null),
      task(2, 'invalid'),
    ], today)

    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({
      key: 'unknown',
      label: 'Data de conclusão desconhecida',
      days: [{ tasks: [{ id: 1 }, { id: 2 }] }],
    })
  })

  it('does not classify a completion from today as history', () => {
    expect(groupCompletedHistoryTasks([task(1, '2026-12-03T12:00:00')], today)).toEqual([])
  })
})
