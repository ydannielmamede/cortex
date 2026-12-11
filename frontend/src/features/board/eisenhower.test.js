import { describe, expect, it } from 'vitest'
import {
  EISENHOWER_INBOX_ID,
  Q1_OVERLOAD_THRESHOLD,
  filterMatrixTasks,
  getEffectiveQuadrant,
  getMatrixDropId,
  getPriorityForQuadrant,
  getQuadrantMeta,
  groupMatrixTasks,
  parseMatrixDropId,
  resolveMatrixDrop,
} from './eisenhower.js'

const sampleTasks = [
  { id: 1, title: 'Projeto X', is_project: true, is_reminder: false, status: 'A fazer', priority: 'média', eisenhower_quadrant: null },
  { id: 2, title: 'Tarefa concluída', is_project: false, is_reminder: false, status: 'Concluído', priority: 'alta', eisenhower_quadrant: 'Q1' },
  { id: 3, title: 'Nova tarefa sem triagem', is_project: false, is_reminder: false, status: 'A fazer', priority: 'média', eisenhower_quadrant: null, due_at: null },
  { id: 4, title: 'Consertar bicicleta', is_project: false, is_reminder: true, status: 'A fazer', priority: 'alta', eisenhower_quadrant: 'Q1', due_at: '2026-12-08T09:00:00' },
  { id: 5, title: 'Estudar arquitetura', is_project: false, is_reminder: false, status: 'Em andamento', priority: 'média', eisenhower_quadrant: 'Q2', due_at: '2026-12-10T10:00:00' },
  { id: 6, title: 'Lembrete novo', is_project: false, is_reminder: true, status: 'A fazer', priority: 'baixa', eisenhower_quadrant: null, due_at: '2026-12-09T08:00:00' },
  { id: 7, title: 'Dormir', is_project: false, is_reminder: true, status: 'A fazer', priority: 'média', eisenhower_quadrant: null, is_recurring: true, due_at: '2026-12-10T23:30:00' },
]

describe('eisenhower matrix helpers', () => {
  it('filtra apenas tarefas e lembretes abertos respeitando tipo e projeto', () => {
    expect(filterMatrixTasks(sampleTasks).map((t) => t.id)).toEqual([3, 4, 5, 6])
    expect(filterMatrixTasks(sampleTasks, { typeFilter: 'tasks' }).map((t) => t.id)).toEqual([3, 5])
    expect(filterMatrixTasks(sampleTasks, { typeFilter: 'reminders' }).map((t) => t.id)).toEqual([4, 6])
    expect(filterMatrixTasks(sampleTasks, { selectedProjectTaskIds: new Set([3, 5]) }).map((t) => t.id)).toEqual([3, 5])
  })

  it('agrupa itens sem quadrante na Caixa de entrada e os demais em Q1-Q4', () => {
    const openTasks = filterMatrixTasks(sampleTasks)
    const grouped = groupMatrixTasks(openTasks)
    expect(grouped.inbox.map((t) => t.id)).toEqual([3, 6])
    expect(grouped.Q1.map((t) => t.id)).toEqual([4])
    expect(grouped.Q2.map((t) => t.id)).toEqual([5])
    expect(grouped.Q3).toEqual([])
    expect(grouped.Q4).toEqual([])
  })

  it('resolve drop entre Caixa de entrada e quadrantes sem disparar quando fica no mesmo lugar', () => {
    const inboxTask = sampleTasks[2]
    expect(resolveMatrixDrop(inboxTask, getMatrixDropId(EISENHOWER_INBOX_ID))).toBeNull()

    const movedToQ1 = resolveMatrixDrop(inboxTask, getMatrixDropId('Q1'))
    expect(movedToQ1?.nextQuadrant).toBe('Q1')
    expect(movedToQ1?.optimisticTask.eisenhower_quadrant).toBe('Q1')

    const q1Task = sampleTasks[3]
    const backToInbox = resolveMatrixDrop(q1Task, getMatrixDropId(null))
    expect(backToInbox?.nextQuadrant).toBeNull()
    expect(backToInbox?.optimisticTask.eisenhower_quadrant).toBeNull()

    expect(parseMatrixDropId('invalid')).toBeUndefined()
    expect(getQuadrantMeta(null).title).toBe('Caixa de entrada')
    expect(getQuadrantMeta('Q2').title).toBe('Agendar')
  })

  it('permite arrastar da Caixa de entrada para todos os quadrantes Q1-Q4 e reagrupa corretamente', () => {
    let tasks = filterMatrixTasks(sampleTasks)
    const inboxTask = tasks.find((item) => item.id === 3)
    expect(inboxTask.eisenhower_quadrant).toBeNull()

    for (const quadrant of ['Q1', 'Q2', 'Q3', 'Q4']) {
      const current = tasks.find((item) => item.id === 3)
      const drop = resolveMatrixDrop(current, getMatrixDropId(quadrant))
      expect(drop).not.toBeNull()
      expect(drop.nextQuadrant).toBe(quadrant)

      tasks = tasks.map((item) => (item.id === 3 ? drop.optimisticTask : item))
      const grouped = groupMatrixTasks(tasks)
      expect(grouped.inbox.some((item) => item.id === 3)).toBe(false)
      expect(grouped[quadrant].some((item) => item.id === 3)).toBe(true)
    }

    expect(resolveMatrixDrop(tasks.find((item) => item.id === 3), '')).toBeNull()
    const back = resolveMatrixDrop(tasks.find((item) => item.id === 3), getMatrixDropId(EISENHOWER_INBOX_ID))
    expect(back?.nextQuadrant).toBeNull()
    tasks = tasks.map((item) => (item.id === 3 ? back.optimisticTask : item))
    expect(groupMatrixTasks(tasks).inbox.some((item) => item.id === 3)).toBe(true)
  })

  it('mapeia e atualiza a prioridade automaticamente de acordo com o quadrante', () => {
    expect(getPriorityForQuadrant('Q1')).toBe('alta')
    expect(getPriorityForQuadrant('Q2')).toBe('média')
    expect(getPriorityForQuadrant('Q3')).toBe('média')
    expect(getPriorityForQuadrant('Q4')).toBe('baixa')
    expect(getPriorityForQuadrant(null)).toBeNull()

    const inboxTask = { ...sampleTasks[2], priority: 'média', eisenhower_quadrant: null }
    const movedQ1 = resolveMatrixDrop(inboxTask, getMatrixDropId('Q1'))
    expect(movedQ1?.optimisticTask.priority).toBe('alta')

    const movedQ4 = resolveMatrixDrop(movedQ1.optimisticTask, getMatrixDropId('Q4'))
    expect(movedQ4?.optimisticTask.priority).toBe('baixa')

    const backToInbox = resolveMatrixDrop(movedQ4.optimisticTask, getMatrixDropId(EISENHOWER_INBOX_ID))
    expect(backToInbox?.optimisticTask.priority).toBe('baixa')
  })

  it('não inclui lembretes marcados como recorrentes na matriz', () => {
    const recurringToday = {
      id: 77,
      title: 'Estudar BD',
      is_project: false,
      is_reminder: true,
      is_recurring: true,
      status: 'A fazer',
      priority: 'média',
      eisenhower_quadrant: 'Q2',
      effective_eisenhower_quadrant: 'Q1',
      promoted_for_today: true,
    }
    expect(filterMatrixTasks([recurringToday])).toEqual([])
    expect(getEffectiveQuadrant(recurringToday)).toBe('Q1')
  })

  it('define rótulo adaptado para uso pessoal em Q3 e limite saudável de Q1', () => {
    const q3 = getQuadrantMeta('Q3')
    expect(q3.title).toContain('resolver rápido')
    expect(Q1_OVERLOAD_THRESHOLD).toBe(5)
  })
})
