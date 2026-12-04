import { describe, expect, it } from 'vitest'
import {
  applyBoardColumnIds,
  applyTaskUpdateInOrder,
  getBoardColumnId,
  getBoardDropNeighbors,
  getBoardTaskNeighbors,
  reorderBoardTasks,
  resolveBoardDrop,
  sortBoardTasks,
} from './boardDropActions.js'
import { isCompletedTaskVisible } from './boardFilters.js'
import { getDropAnimationConfig } from './motion.js'

const statuses = ['A fazer', 'Em andamento', 'Concluído']
const categories = [
  { id: 1, name: 'Casa', color: '#65A30D' },
  { id: 2, name: 'Faculdade', color: '#4F46E5' },
]

const baseTask = {
  id: 42,
  title: 'Revisar entrega',
  status: 'A fazer',
  category: categories[0],
  category_id: 1,
  completed_at: null,
}

describe('boardDropActions', () => {
  it('builds the source column id for status and category board modes', () => {
    expect(getBoardColumnId(baseTask, 'status')).toBe('status:A fazer')
    expect(getBoardColumnId(baseTask, 'category')).toBe('category:1:status:A fazer')
  })

  it('ignores drops onto the same column or outside valid columns', () => {
    expect(resolveBoardDrop({ task: baseTask, targetId: 'status:A fazer', statuses, categories })).toBeNull()
    expect(resolveBoardDrop({ task: baseTask, targetId: 'category:1:status:A fazer', statuses, categories })).toBeNull()
    expect(resolveBoardDrop({ task: baseTask, targetId: '', statuses, categories })).toBeNull()
  })

  it('resolves neighbors from the visible list and skips the dragged task', () => {
    const tasks = [{ id: 1 }, { id: 2 }, { id: 3 }]
    const rects = new Map([
      [1, { top: 0, height: 40 }],
      [2, { top: 50, height: 40 }],
      [3, { top: 100, height: 40 }],
    ])

    expect(getBoardDropNeighbors(tasks, 2, 45, (id) => rects.get(id))).toEqual({
      antes_id: 1,
      depois_id: 3,
    })
    expect(getBoardDropNeighbors(tasks, 2, -10, (id) => rects.get(id))).toEqual({
      antes_id: null,
      depois_id: 1,
    })
    expect(getBoardDropNeighbors(tasks, 2, 200, (id) => rects.get(id))).toEqual({
      antes_id: 3,
      depois_id: null,
    })
    expect(getBoardTaskNeighbors(tasks, 2)).toEqual({ antes_id: 1, depois_id: 3 })
  })

  it('allows a valid same-column drop when manual reordering is enabled', () => {
    expect(resolveBoardDrop({
      task: baseTask,
      targetId: 'status:A fazer',
      statuses,
      categories,
      allowSameColumn: true,
    })).toEqual({
      statusChanged: false,
      categoryChanged: false,
      patch: {},
      optimisticTask: {
        ...baseTask,
        completed_at: null,
      },
    })
  })

  it('sorts by due date or priority without changing the source order', () => {
    const tasks = [
      { id: 1, due_at: null, priority: 'média' },
      { id: 2, due_at: '2026-12-05T10:00:00', priority: 'baixa' },
      { id: 3, due_at: '2026-12-04T10:00:00', priority: 'alta' },
    ]

    expect(sortBoardTasks(tasks, 'deadline').map((task) => task.id)).toEqual([3, 2, 1])
    expect(sortBoardTasks(tasks, 'priority').map((task) => task.id)).toEqual([3, 1, 2])
    expect(sortBoardTasks(tasks, 'manual')).toBe(tasks)
    expect(tasks.map((task) => task.id)).toEqual([1, 2, 3])
  })

  it('reorders optimistically and applies the server column id order', () => {
    const tasks = [
      { id: 1, status: 'A fazer' },
      { id: 2, status: 'Em andamento' },
      { id: 3, status: 'Em andamento' },
      { id: 4, status: 'Concluído' },
    ]
    const moved = { ...tasks[0], status: 'Em andamento' }
    const optimistic = reorderBoardTasks(tasks, moved, null, 2)

    expect(optimistic.filter((task) => task.status === 'Em andamento').map((task) => task.id)).toEqual([1, 2, 3])
    expect(applyBoardColumnIds(optimistic, 'Em andamento', [3, 1, 2])
      .filter((task) => task.status === 'Em andamento')
      .map((task) => task.id)).toEqual([3, 1, 2])
  })

  it('moves a task whose status changed to its persisted order position', () => {
    const tasks = [
      { id: 1, status: 'A fazer', ordem: 1000 },
      { id: 2, status: 'Em andamento', ordem: 1000 },
      { id: 3, status: 'Em andamento', ordem: 2000 },
    ]

    expect(applyTaskUpdateInOrder(tasks, {
      ...tasks[0],
      status: 'Em andamento',
      ordem: 3000,
    }).filter((task) => task.status === 'Em andamento').map((task) => task.id)).toEqual([2, 3, 1])
  })

  it('produces an optimistic completed task visible immediately in today completed column', () => {
    const nowIso = '2026-12-04T14:30:00.000Z'
    const resolved = resolveBoardDrop({
      task: baseTask,
      targetId: 'status:Concluído',
      statuses,
      categories,
      nowIso,
    })

    expect(resolved).toEqual({
      statusChanged: true,
      categoryChanged: false,
      patch: { status: 'Concluído' },
      optimisticTask: {
        ...baseTask,
        status: 'Concluído',
        completed_at: nowIso,
      },
    })
    expect(isCompletedTaskVisible(resolved.optimisticTask, 'relevant', '2026-12-04')).toBe(true)
  })

  it('updates both category and status optimistically in category-lane mode and clears completed_at on reopen', () => {
    const completedTask = {
      ...baseTask,
      status: 'Concluído',
      completed_at: '2026-12-04T10:00:00.000Z',
    }
    const resolved = resolveBoardDrop({
      task: completedTask,
      targetId: 'category:2:status:Em andamento',
      statuses,
      categories,
    })

    expect(resolved).toEqual({
      statusChanged: true,
      categoryChanged: true,
      patch: { status: 'Em andamento', category_id: 2 },
      optimisticTask: {
        ...completedTask,
        status: 'Em andamento',
        category: categories[1],
        category_id: 2,
        completed_at: null,
      },
    })
  })

  it('disables drop animation duration under reduced motion and keeps compositor keyframes otherwise', () => {
    expect(getDropAnimationConfig(true)).toEqual({ duration: 0 })
    const normal = getDropAnimationConfig(false)
    expect(normal.duration).toBe(180)
    expect(normal.keyframes({
      transform: {
        initial: { x: 24, y: 12, scaleX: 1, scaleY: 1 },
        final: { x: 0, y: 0, scaleX: 1, scaleY: 1 },
      },
    })).toEqual([
      { transform: 'translate3d(24px, 12px, 0) scale(1, 1)' },
      { transform: 'translate3d(0px, 0px, 0) scale(1, 1)' },
    ])
  })
})
