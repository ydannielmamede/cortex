import { describe, expect, it } from 'vitest'
import { findProjectForTask, getNextProjectTask, getProjectSummary, sortProjectSummaries } from './projects.js'

const sampleProjects = [
  {
    id: 1,
    title: 'Estudos',
    tasks: [
      { id: 10, title: 'Ler capítulo 1', status: 'Concluído', due_at: '2026-12-01T10:00:00' },
      { id: 11, title: 'Fazer resumo', status: 'Em andamento', due_at: '2026-12-05T10:00:00' },
    ],
    directories: [
      {
        id: 100,
        name: 'Módulo 1',
        tasks: [
          { id: 12, title: 'Resolver exercícios', status: 'A fazer', due_at: null },
        ],
      },
    ],
  },
  {
    id: 2,
    title: 'Casa',
    tasks: [],
    directories: [],
  },
]

describe('projects utils', () => {
  it('encontra o projeto de uma tarefa solta ou dentro de tópico', () => {
    expect(findProjectForTask(sampleProjects, { id: 12 })?.id).toBe(1)
    expect(findProjectForTask(sampleProjects, { id: 99, parent_task_id: 2 })?.id).toBe(2)
    expect(findProjectForTask(sampleProjects, { id: 999 })).toBeNull()
  })

  it('calcula o resumo do projeto incluindo atrasadas e progresso', () => {
    const summary = getProjectSummary(sampleProjects[0], '2026-12-06')
    expect(summary.taskCount).toBe(3)
    expect(summary.completedTasks).toBe(1)
    expect(summary.inProgressCount).toBe(1)
    expect(summary.overdueCount).toBe(1)
    expect(summary.completed).toBe(false)
    expect(summary.nextTask?.id).toBe(11)
  })

  it('prioriza tarefas com prazo antes de tarefas sem prazo em getNextProjectTask', () => {
    const next = getNextProjectTask([
      { id: 1, title: 'Sem prazo', status: 'A fazer', due_at: null },
      { id: 2, title: 'Com prazo', status: 'A fazer', due_at: '2026-12-10T09:00:00' },
    ])
    expect(next?.id).toBe(2)
  })

  it('ordena projetos priorizando os que têm tarefas atrasadas', () => {
    const ordered = sortProjectSummaries([sampleProjects[1], sampleProjects[0]], 'priority')
    expect(ordered[0].id).toBe(1)
  })
})
