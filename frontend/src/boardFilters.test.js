import { addDays, format } from 'date-fns'
import { describe, expect, it } from 'vitest'
import { isBoardTaskVisible, isCompletedTaskVisible } from './boardFilters.js'

const today = '2026-06-20'

function taskCompletedOn(date) {
  return { completed_at: new Date(`${date}T12:00:00`).toISOString() }
}

describe('isCompletedTaskVisible', () => {
  it('shows only tasks completed today in the relevant scope', () => {
    expect(isCompletedTaskVisible(taskCompletedOn(today), 'relevant', today)).toBe(true)
    expect(isCompletedTaskVisible(taskCompletedOn('2026-06-19'), 'relevant', today)).toBe(false)
  })

  it('shows the last seven calendar dates in the week scope', () => {
    const firstIncludedDate = format(addDays(new Date(`${today}T12:00:00`), -6), 'yyyy-MM-dd')
    const firstExcludedDate = format(addDays(new Date(`${today}T12:00:00`), -7), 'yyyy-MM-dd')

    expect(isCompletedTaskVisible(taskCompletedOn(firstIncludedDate), 'week', today)).toBe(true)
    expect(isCompletedTaskVisible(taskCompletedOn(today), 'week', today)).toBe(true)
    expect(isCompletedTaskVisible(taskCompletedOn(firstExcludedDate), 'week', today)).toBe(false)
  })

  it('shows old tasks without a completion timestamp only in the all scope', () => {
    const legacyTask = { completed_at: null }

    expect(isCompletedTaskVisible(legacyTask, 'relevant', today)).toBe(false)
    expect(isCompletedTaskVisible(legacyTask, 'week', today)).toBe(false)
    expect(isCompletedTaskVisible(legacyTask, 'all', today)).toBe(true)
  })

  it('shows every completed task in the all scope', () => {
    expect(isCompletedTaskVisible(taskCompletedOn('2020-01-01'), 'all', today)).toBe(true)
  })
})

describe('isBoardTaskVisible', () => {
  const baseContext = {
    scope: 'relevant',
    isFilteredBoard: true,
    today: '2026-06-20',
    weekStart: '2026-06-15',
    weekEnd: '2026-06-21',
    newlyCreatedBoardTaskIds: new Set(),
  }

  it('mostra tarefas Q1 mesmo sem prazo no foco inicial do Kanban', () => {
    expect(isBoardTaskVisible(
      { id: 1, status: 'A fazer', due_at: null, eisenhower_quadrant: 'Q1' },
      baseContext,
    )).toBe(true)

    expect(isBoardTaskVisible(
      { id: 10, status: 'A fazer', due_at: null, eisenhower_quadrant: 'Q2', effective_eisenhower_quadrant: 'Q1' },
      baseContext,
    )).toBe(true)

    expect(isBoardTaskVisible(
      { id: 2, status: 'A fazer', due_at: null, eisenhower_quadrant: 'Q2' },
      baseContext,
    )).toBe(false)

    expect(isBoardTaskVisible(
      { id: 3, status: 'A fazer', due_at: null, eisenhower_quadrant: null },
      baseContext,
    )).toBe(false)
  })

  it('mantém Em andamento e prazos de hoje/atrasados visíveis no Foco', () => {
    expect(isBoardTaskVisible(
      { id: 4, status: 'Em andamento', due_at: null, eisenhower_quadrant: null },
      baseContext,
    )).toBe(true)

    expect(isBoardTaskVisible(
      { id: 5, status: 'A fazer', due_at: '2026-06-19T09:00:00', eisenhower_quadrant: 'Q3' },
      baseContext,
    )).toBe(true)

    expect(isBoardTaskVisible(
      { id: 6, status: 'A fazer', due_at: '2026-06-21T09:00:00', eisenhower_quadrant: 'Q2' },
      baseContext,
    )).toBe(false)

    expect(isBoardTaskVisible(
      { id: 6, status: 'A fazer', due_at: '2026-06-21T09:00:00', eisenhower_quadrant: 'Q2' },
      { ...baseContext, scope: 'week' },
    )).toBe(true)
  })
})
