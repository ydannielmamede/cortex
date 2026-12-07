import { describe, expect, it } from 'vitest'
import {
  findProjectForTask,
  getNextProjectTask,
  getProjectSummary,
  getTaskOrigin,
  sortProjectSummaries,
} from './projects.js'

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

  it('retorna o nome do projeto quando a tarefa pertence a um projeto', () => {
    const fromDirectory = getTaskOrigin(sampleProjects, { id: 12 })
    expect(fromDirectory).toEqual({
      label: 'Estudos',
      title: 'Projeto: Estudos',
      isProject: true,
      project: sampleProjects[0],
    })

    const fromParent = getTaskOrigin(sampleProjects, { id: 99, parent_task_id: 2 })
    expect(fromParent).toEqual({
      label: 'Casa',
      title: 'Projeto: Casa',
      isProject: true,
      project: sampleProjects[1],
    })
  })

  it('retorna Lembrete quando a tarefa não pertence a nenhum projeto', () => {
    expect(getTaskOrigin(sampleProjects, { id: 999, is_reminder: true })).toEqual({
      label: 'Lembrete',
      title: 'Lembrete',
      isProject: false,
      project: null,
    })

    expect(getTaskOrigin(sampleProjects, { id: 998, is_reminder: false })).toEqual({
      label: 'Lembrete',
      title: 'Lembrete',
      isProject: false,
      project: null,
    })
  })

  it('retorna null em getTaskOrigin quando nenhuma tarefa é informada', () => {
    expect(getTaskOrigin(sampleProjects, null)).toBeNull()
  })
})
