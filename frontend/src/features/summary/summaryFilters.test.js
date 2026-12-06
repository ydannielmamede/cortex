import { describe, expect, it } from 'vitest'
import {
  buildOrientationMessage,
  computeDayProgress,
  formatEstimatedMinutes,
  getDayGreeting,
  getOverdueTasks,
  getPostponeDueAt,
  isDayCompletelyFree,
  selectAttentionProjects,
  selectFocusPlan,
} from './summaryFilters.js'

const sampleTasks = [
  { id: 1, title: 'Projeto Principal', is_project: true, is_reminder: false, status: 'A fazer', priority: 'alta', due_at: null },
  { id: 2, title: 'Lembrete atrasado normal', is_project: false, is_reminder: true, status: 'A fazer', priority: 'média', due_at: '2026-12-04T09:00:00' },
  { id: 3, title: 'Lembrete hoje alta', is_project: false, is_reminder: true, status: 'A fazer', priority: 'alta', due_at: '2026-12-06T14:00:00' },
  { id: 4, title: 'Tarefa em andamento', is_project: false, is_reminder: false, status: 'Em andamento', priority: 'média', due_at: null },
  { id: 5, title: 'Concluída hoje', is_project: false, is_reminder: true, status: 'Concluído', priority: 'baixa', due_at: '2026-12-06T08:00:00' },
  { id: 6, title: 'Tarefa atrasada alta', is_project: false, is_reminder: false, status: 'A fazer', priority: 'alta', due_at: '2026-12-05T11:00:00' },
]

describe('summaryFilters', () => {
  it('retorna saudação conforme horário do dia', () => {
    expect(getDayGreeting(new Date('2026-12-06T09:00:00'))).toBe('Bom dia')
    expect(getDayGreeting(new Date('2026-12-06T15:00:00'))).toBe('Boa tarde')
    expect(getDayGreeting(new Date('2026-12-06T20:00:00'))).toBe('Boa noite')
  })

  it('considera dia livre apenas sem atrasadas, previstas para hoje ou em andamento', () => {
    expect(isDayCompletelyFree({ overdue: 0, dueTodayOpen: 0, inProgress: 0 })).toBe(true)
    expect(isDayCompletelyFree({ overdue: 0, dueTodayOpen: 0, inProgress: 1 })).toBe(false)
    expect(isDayCompletelyFree({ overdue: 1, dueTodayOpen: 0, inProgress: 0 })).toBe(false)
  })

  it('monta mensagem concreta de orientação com prioridades, atraso e tempo restante', () => {
    const message = buildOrientationMessage({
      highPriority: 3,
      overdue: 1,
      dueTodayOpen: 0,
      inProgress: 0,
      completedToday: 0,
      estimatedMinutesRemaining: 95,
    })
    expect(message).toContain('3 prioridades altas')
    expect(message).toContain('1 tarefa atrasada')
    expect(message).toContain('1h 35m')
  })

  it('calcula progresso do dia corretamente', () => {
    expect(computeDayProgress({ completedToday: 4, remainingToday: 3 })).toEqual({
      completed: 4,
      remaining: 3,
      total: 7,
      percent: 57,
    })
  })

  it('escolhe um único foco principal com motivo claro e até duas alternativas', () => {
    const plan = selectFocusPlan(sampleTasks, '2026-12-06')
    expect(plan.primary?.task.id).toBe(6)
    expect(plan.primary?.reason).toContain('Atrasada')
    expect(plan.primary?.reason).toContain('prioridade alta')
    expect(plan.alternatives.map((item) => item.task.id)).toEqual([4, 2])
  })

  it('separa somente tarefas atrasadas em getOverdueTasks', () => {
    const overdue = getOverdueTasks(sampleTasks, '2026-12-06')
    expect(overdue.map((item) => item.id)).toEqual([2, 6])
  })

  it('adia tarefa para amanhã preservando o horário quando existente', () => {
    const now = new Date('2026-12-06T11:30:00')
    expect(getPostponeDueAt('2026-12-04T14:15:00', now)).toBe('2026-12-07T14:15:00')
    expect(getPostponeDueAt(null, now)).toBe('2026-12-07T09:00:00')
  })

  it('seleciona até 3 projetos distintos: mais atrasado, em andamento e quase concluído', () => {
    const projects = [
      { id: 1, title: 'Atrasado', total_tasks: 4, completed_tasks: 1, in_progress_tasks: 0, overdue_tasks: 2, progress_percent: 25 },
      { id: 2, title: 'Ativo', total_tasks: 5, completed_tasks: 2, in_progress_tasks: 2, overdue_tasks: 0, progress_percent: 40 },
      { id: 3, title: 'Quase', total_tasks: 4, completed_tasks: 3, in_progress_tasks: 0, overdue_tasks: 0, progress_percent: 75 },
      { id: 4, title: 'Concluido', total_tasks: 2, completed_tasks: 2, in_progress_tasks: 0, overdue_tasks: 0, progress_percent: 100 },
    ]
    const selected = selectAttentionProjects(projects, 3)
    expect(selected.map((p) => [p.id, p.attentionReason])).toEqual([
      [1, 'Com atrasos'],
      [2, 'Em andamento'],
      [3, 'Quase concluído'],
    ])
  })

  it('formata minutos estimados', () => {
    expect(formatEstimatedMinutes(45)).toBe('45 min')
    expect(formatEstimatedMinutes(95)).toBe('1h 35m')
  })
})
