import { addDays, format } from 'date-fns'
import { describe, expect, it } from 'vitest'
import {
  BOARD_FILTER_REMINDERS,
  KANBAN_WIP_LIMIT,
  filterBoardSourceTasks,
  isBoardTaskVisible,
  isCompletedTaskVisible,
} from './boardFilters.js'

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

describe('filterBoardSourceTasks', () => {
  const items = [
    { id: 1, title: 'Projeto', is_project: true, is_reminder: false },
    { id: 2, title: 'Lembrete avulso', is_project: false, is_reminder: true },
    { id: 3, title: 'Tarefa do projeto A', is_project: false, is_reminder: false },
    { id: 4, title: 'Tarefa do projeto B', is_project: false, is_reminder: false },
    { id: 5, title: 'Dormir', is_project: false, is_reminder: true, is_recurring: true },
  ]

  it('retorna lembretes avulsos e exclui recorrentes quando BOARD_FILTER_REMINDERS está selecionado', () => {
    expect(
      filterBoardSourceTasks(items, { boardProjectId: BOARD_FILTER_REMINDERS }).map((item) => item.id),
    ).toEqual([2])
  })

  it('retorna lembretes avulsos e tarefas de projeto quando o filtro está vazio', () => {
    expect(
      filterBoardSourceTasks(items, { boardProjectId: '' }).map((item) => item.id),
    ).toEqual([2, 3, 4])
  })

  it('exclui recorrentes ao filtrar tarefas de um projeto', () => {
    expect(
      filterBoardSourceTasks(items, {
        boardProjectId: '1',
        selectedProjectTaskIds: new Set([3, 5]),
      }).map((item) => item.id),
    ).toEqual([3])
  })

  it('retorna somente tarefas do projeto selecionado', () => {
    expect(
      filterBoardSourceTasks(items, {
        boardProjectId: '1',
        selectedProjectTaskIds: new Set([3]),
      }).map((item) => item.id),
    ).toEqual([3])
  })

  it('define limite suave de WIP para Em andamento no Kanban', () => {
    expect(KANBAN_WIP_LIMIT).toBe(3)
  })
})
