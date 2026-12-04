import { describe, expect, it } from 'vitest'
import { resolveCalendarDrop } from './calendarDropActions.js'

describe('resolveCalendarDrop', () => {
  it('removes a normal task deadline when dropped on Sem data', () => {
    const calendarEvent = { task_id: 12, title: 'Revisar orçamento', completed: false }
    expect(resolveCalendarDrop(
      { calendarEvent },
      { type: 'undated-tasks' },
      'calendar-undated-tasks',
    )).toEqual({ type: 'remove-deadline', calendarEvent })
  })

  it('does not remove the deadline from a recurring occurrence', () => {
    expect(resolveCalendarDrop(
      { calendarEvent: { task_id: 12, rule_id: 3, completed: false } },
      { type: 'undated-tasks' },
      'calendar-undated-tasks',
    )).toBeNull()
  })

  it('does not move completed tasks to the pending undated list', () => {
    expect(resolveCalendarDrop(
      { calendarEvent: { task_id: 12, completed: true } },
      { type: 'undated-tasks' },
      'calendar-undated-tasks',
    )).toBeNull()
  })

  it('preserves moving undated tasks and calendar events between days', () => {
    const day = { type: 'calendar-day' }
    const task = { id: 8 }
    const calendarEvent = { task_id: 12 }

    expect(resolveCalendarDrop({ undatedTask: task }, day, '2026-12-10'))
      .toEqual({ type: 'set-deadline', task, dayKey: '2026-12-10' })
    expect(resolveCalendarDrop({ calendarEvent }, day, '2026-12-10'))
      .toEqual({ type: 'move-event', calendarEvent, dayKey: '2026-12-10' })
  })
})
