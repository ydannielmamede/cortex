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
const baseTask = {
  id: 42,
  title: 'Revisar entrega',
  status: 'A fazer',
  completed_at: null,
}

describe('boardDropActions', () => {
  it('builds source column ids by status only', () => {
    expect(getBoardColumnId(baseTask)).toBe('status:A fazer')
  })

  it('ignores drops onto the same column or outside valid columns', () => {
    expect(resolveBoardDrop({ task: baseTask, targetId: 'status:A fazer', statuses })).toBeNull()
    expect(resolveBoardDrop({ task: baseTask, targetId: 'category:1:status:A fazer', statuses })).toBeNull()
    expect(resolveBoardDrop({ task: baseTask, targetId: '', statuses })).toBeNull()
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
      allowSameColumn: true,
    })).toEqual({
      statusChanged: false,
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

  it('orders Kanban tasks automatically by Eisenhower quadrant (Q1 to Q4, then inbox) and priority', () => {
    const tasks = [
      { id: 1, priority: 'alta', eisenhower_quadrant: null, due_at: '2026-12-01T09:00:00' },
      { id: 2, priority: 'média', eisenhower_quadrant: 'Q4', due_at: null },
      { id: 3, priority: 'alta', eisenhower_quadrant: 'Q2', due_at: '2026-12-03T09:00:00' },
      { id: 4, priority: 'baixa', eisenhower_quadrant: 'Q1', due_at: '2026-12-05T09:00:00' },
      { id: 5, priority: 'alta', eisenhower_quadrant: 'Q1', due_at: '2026-12-06T09:00:00' },
      { id: 6, priority: 'média', eisenhower_quadrant: 'Q3', due_at: null },
    ]

    expect(sortBoardTasks(tasks, 'priority').map((task) => task.id)).toEqual([5, 4, 3, 6, 2, 1])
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
      nowIso,
    })

    expect(resolved).toEqual({
      statusChanged: true,
      patch: { status: 'Concluído' },
      optimisticTask: {
        ...baseTask,
        status: 'Concluído',
        completed_at: nowIso,
      },
    })
    expect(isCompletedTaskVisible(resolved.optimisticTask, 'relevant', '2026-12-04')).toBe(true)
  })

  it('does not accept category lanes and clears completed_at on reopen', () => {
    const completedTask = {
      ...baseTask,
      status: 'Concluído',
      completed_at: '2026-12-04T10:00:00.000Z',
    }
    const resolved = resolveBoardDrop({
      task: completedTask,
      targetId: 'category:2:status:Em andamento',
      statuses,
    })

    expect(resolved).toBeNull()

    const reopened = resolveBoardDrop({
      task: completedTask,
      targetId: 'status:Em andamento',
      statuses,
    })
    expect(reopened).toEqual({
      statusChanged: true,
      patch: { status: 'Em andamento' },
      optimisticTask: { ...completedTask, status: 'Em andamento', completed_at: null },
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
